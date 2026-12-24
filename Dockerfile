FROM node:22-alpine
WORKDIR /app

COPY package.json server.js ./
COPY public ./public
COPY assets ./assets

RUN mkdir -p /app/data /app/uploads

ENV NODE_ENV=production
ENV PORT=10000
EXPOSE 10000

CMD ["node", "server.js"]
