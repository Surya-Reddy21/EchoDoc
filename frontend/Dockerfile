FROM node:20-bookworm-slim

WORKDIR /app

COPY package*.json ./
RUN npm install

COPY . .

ENV VITE_BACKEND_URL=http://backend:3001

EXPOSE 5173

CMD ["sh", "-c", "npm run dev -- --host 0.0.0.0"]
