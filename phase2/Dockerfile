FROM node:24-bookworm-slim
WORKDIR /app/phase2
COPY phase2/package*.json ./
RUN npm ci --omit=dev --ignore-scripts && mkdir -p target && chown node target && command -v flock && command -v setpriv
COPY phase4/app/idl.json /app/phase4/app/idl.json
COPY phase2/keeper.mjs phase2/round.mjs phase2/bots.mjs phase2/rooms.mjs phase2/rooms.sh phase2/keeper-entry.sh phase2/trophy.mjs ./
ENV BIND=0.0.0.0 PORT=8787 ANCHOR_WALLET=/run/secrets/devnet.json
VOLUME ["/app/phase2/target"]
EXPOSE 8787
HEALTHCHECK --interval=30s --timeout=5s CMD node -e "fetch('http://127.0.0.1:'+process.env.PORT+'/healthz').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
ENTRYPOINT ["bash","keeper-entry.sh"]
