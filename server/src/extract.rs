//! Axum's extractors, with rejections turned into `AppError`, so every error
//! response has the same JSON shape.

use axum::extract::FromRequestParts;

use crate::error::AppError;

#[derive(FromRequestParts)]
#[from_request(via(axum::extract::Path), rejection(AppError))]
pub struct Path<T>(pub T);
