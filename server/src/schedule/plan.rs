//! When the morning edition is made: a pure decision over the time, the
//! schedule and the state of today's edition.

use jiff::civil::Time;
use jiff::{Timestamp, ZonedDateTime};

use crate::editions::Status;

/// When the edition is made on its own: every day at a time of day in the
/// paper's time zone, or never.
#[derive(Clone, Copy, Debug, PartialEq)]
pub enum Schedule {
    Daily(Time),
    Manual,
}

#[derive(Debug, thiserror::Error)]
#[error("EDITION_SCHEDULE must be HH:MM or manual")]
pub struct InvalidSchedule;

impl std::str::FromStr for Schedule {
    type Err = InvalidSchedule;

    fn from_str(value: &str) -> Result<Self, Self::Err> {
        if value == "manual" {
            return Ok(Self::Manual);
        }
        Time::strptime("%H:%M", value)
            .map(Self::Daily)
            .map_err(|_| InvalidSchedule)
    }
}

/// What the schedule does next.
#[derive(Debug, PartialEq)]
pub enum Action {
    /// Make today's edition now.
    Start,
    /// Nothing to do until then; decide again at that time.
    WaitUntil(Timestamp),
    /// Nothing will ever start on its own.
    Stop,
}

/// Decides what the schedule does at `now` (in the paper's time zone), given
/// the state of today's edition and how many times the schedule has already
/// started it today. A day without an edition, or with one an earlier server
/// left unfinished, is started once its time has come, also when the server
/// starts late.
pub fn next_action(
    now: &ZonedDateTime,
    schedule: Schedule,
    today: Option<Status>,
    attempts: u32,
) -> Action {
    let Schedule::Daily(time) = schedule else {
        return Action::Stop;
    };
    let run_at = |date: jiff::civil::Date| {
        date.to_datetime(time)
            .to_zoned_datetime(now.time_zone().clone())
            .map(|zoned| zoned.timestamp())
    };
    let Ok(today_at) = run_at(now.date()) else {
        return Action::Stop;
    };
    let due = now.timestamp() >= today_at;
    let open = matches!(today, None | Some(Status::Failed)) && attempts == 0;
    match (due, open) {
        (true, true) => Action::Start,
        (false, true) => Action::WaitUntil(today_at),
        (_, false) => match now.date().tomorrow().map(run_at) {
            Ok(Ok(tomorrow_at)) => Action::WaitUntil(tomorrow_at),
            _ => Action::Stop,
        },
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use jiff::civil::time;

    const FIVE: Schedule = Schedule::Daily(time(5, 0, 0, 0));

    fn zurich(datetime: &str) -> ZonedDateTime {
        format!("{datetime}[Europe/Zurich]").parse().unwrap()
    }

    fn at(timestamp: &str) -> Action {
        Action::WaitUntil(timestamp.parse().unwrap())
    }

    #[test]
    fn parses_the_schedule() {
        assert_eq!("05:00".parse::<Schedule>().unwrap(), FIVE);
        assert_eq!("manual".parse::<Schedule>().unwrap(), Schedule::Manual);
        assert!("5 am".parse::<Schedule>().is_err());
        assert!("25:00".parse::<Schedule>().is_err());
        assert!("".parse::<Schedule>().is_err());
    }

    #[test]
    fn morning_run() {
        let now = zurich("2026-12-21T05:00");
        assert_eq!(next_action(&now, FIVE, None, 0), Action::Start);
    }

    #[test]
    fn waits_for_the_morning() {
        let now = zurich("2026-12-21T04:59");
        assert_eq!(next_action(&now, FIVE, None, 0), at("2026-12-21T04:00:00Z"));
    }

    #[test]
    fn already_published() {
        let now = zurich("2026-12-21T05:00");
        assert_eq!(
            next_action(&now, FIVE, Some(Status::Published), 0),
            at("2026-12-22T04:00:00Z")
        );
    }

    #[test]
    fn published_before_the_time_is_not_made_again() {
        let now = zurich("2026-12-21T04:30");
        assert_eq!(
            next_action(&now, FIVE, Some(Status::Published), 0),
            at("2026-12-22T04:00:00Z")
        );
    }

    #[test]
    fn being_made_is_not_started_again() {
        let now = zurich("2026-12-21T05:00");
        assert_eq!(
            next_action(&now, FIVE, Some(Status::Generating), 0),
            at("2026-12-22T04:00:00Z")
        );
    }

    #[test]
    fn time_zone_change_to_summer_time() {
        // Clocks go from 02:00 to 03:00 on 29 March 2026.
        let after_yesterdays_run = zurich("2026-03-28T05:30");
        assert_eq!(
            next_action(&after_yesterdays_run, FIVE, Some(Status::Published), 1),
            at("2026-03-29T03:00:00Z")
        );
        let night = zurich("2026-03-29T01:30");
        assert_eq!(
            next_action(&night, FIVE, None, 0),
            at("2026-03-29T03:00:00Z")
        );
    }

    #[test]
    fn time_zone_change_to_winter_time() {
        // Clocks go from 03:00 back to 02:00 on 25 October 2026.
        let after_yesterdays_run = zurich("2026-10-24T05:30");
        assert_eq!(
            next_action(&after_yesterdays_run, FIVE, Some(Status::Published), 1),
            at("2026-10-25T04:00:00Z")
        );
        let night = zurich("2026-10-25T02:30");
        assert_eq!(
            next_action(&night, FIVE, None, 0),
            at("2026-10-25T04:00:00Z")
        );
    }

    #[test]
    fn manual_schedule() {
        let now = zurich("2026-12-21T05:00");
        assert_eq!(next_action(&now, Schedule::Manual, None, 0), Action::Stop);
    }

    #[test]
    fn server_was_down_at_five() {
        let now = zurich("2026-12-21T06:10");
        assert_eq!(next_action(&now, FIVE, None, 0), Action::Start);
    }

    #[test]
    fn interrupted_edition_is_started_again() {
        let now = zurich("2026-12-21T06:10");
        assert_eq!(
            next_action(&now, FIVE, Some(Status::Failed), 0),
            Action::Start
        );
    }

    #[test]
    fn a_failed_morning_run_waits_for_the_next_day() {
        let now = zurich("2026-12-21T05:02");
        assert_eq!(
            next_action(&now, FIVE, Some(Status::Failed), 1),
            at("2026-12-22T04:00:00Z")
        );
    }
}
