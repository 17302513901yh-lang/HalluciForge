# HalluciForge's MCP server on stdio. Directories such as Glama build this to list the tools; for your own use,
# `npx -y halluciforge mcp` is simpler. No dependencies, no network, no files outside the image.
#
#   docker build -t halluciforge .
#   docker run -i --rm halluciforge
FROM node:22-slim
WORKDIR /app
ENV NODE_ENV=production
COPY package.json LICENSE ./
COPY src ./src
USER node
ENTRYPOINT ["node", "src/cli.mjs", "mcp"]
CMD ["--tools", "all"]
