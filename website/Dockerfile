# The website: the app and the account service.
FROM node:24-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY . .
RUN npx vite build

FROM node:24-alpine AS app
WORKDIR /app
COPY package.json ./
COPY shared ./shared
COPY server ./server
COPY accounts ./accounts
COPY --from=build /app/dist ./dist
ENV HOST=0.0.0.0 PORT=4173 UDUZGAK_DIR=/accounts UDUZGAK_DEMO=0
RUN mkdir /accounts && chown node:node /accounts
USER node
EXPOSE 4173
CMD ["node", "accounts/run.mjs"]
