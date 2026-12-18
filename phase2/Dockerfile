FROM node:24-bookworm-slim
WORKDIR /app/phase2
COPY phase2/package*.json ./
RUN npm ci --omit=dev --ignore-scripts && mkdir -p target && chown node target && command -v flock
COPY phase4/app/idl.json /app/phase4/app/idl.json
COPY phase2/keeper.mjs phase2/round.mjs phase2/bots.mjs phase2/service.sh phase2/trophy.mjs ./
USER node
ENV ANCHOR_WALLET=/run/secrets/devnet.json
VOLUME ["/app/phase2/target"]
CMD ["bash","service.sh"]
