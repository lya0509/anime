FROM node:22-alpine

RUN apk add --no-cache ffmpeg yt-dlp

WORKDIR /app

ENV PUPPETEER_SKIP_DOWNLOAD=true
COPY package.json package-lock.json* ./
RUN npm install --omit=dev

COPY . .

ENV PORT=3003
ENV DISABLE_AUTH=true
ENV DISABLE_RATE_LIMIT=true
ENV DEFAULT_ANIME_DOMAIN=animeav1.com
EXPOSE 3003

CMD ["npm", "start"]
