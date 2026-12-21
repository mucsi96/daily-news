# Node runs the TypeScript directly by stripping its types; no dependencies.
FROM docker.io/library/node:26-alpine
WORKDIR /app
COPY server.ts .
ENV PORT=8154
EXPOSE 8154
USER node
CMD ["node", "server.ts"]
