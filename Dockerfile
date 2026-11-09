# Multi-stage Dockerfile for Node.js REST API

FROM node:24-alpine AS base
WORKDIR /app

# Dependency installation stage
FROM base AS dependencies
COPY package*.json ./
RUN npm ci --omit=dev

# Development stage (with devDependencies like nodemon)
FROM base AS development
ENV NODE_ENV=development
COPY package*.json ./
RUN npm install
COPY . .
EXPOSE 5000
CMD ["npm", "run", "dev"]

# Production builder stage
FROM base AS production
ENV NODE_ENV=production
COPY package*.json ./
RUN npm ci --omit=dev
COPY . .
USER node
EXPOSE 5000
CMD ["npm", "start"]

