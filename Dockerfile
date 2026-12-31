# The server add-on: keeps files for one owner, and offers folders to others. It needs no packages.
FROM node:24-alpine
WORKDIR /app
COPY package.json ./
COPY shared ./shared
COPY server ./server
ENV HOST=0.0.0.0 PORT=4180 UDUZGAK_FILES=/files UDUZGAK_SETTINGS=/settings
RUN mkdir /files /settings && chown node:node /files /settings
USER node
EXPOSE 4180
CMD ["node", "server/run.mjs"]
