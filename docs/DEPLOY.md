# Deploying to battleships.x4d.nl

One container serves the built client, the HTTP API and the WebSocket (`/ws`) on a single port. It binds to `127.0.0.1:3004` on the host; a reverse proxy in front handles TLS.

## 1. DNS
Point an `A` (and `AAAA` if you use IPv6) record for `battleships.x4d.nl` at the Linode's IP.

## 2. Run the container
```sh
git clone git@github.com:martijnd/battleships.git
cd battleships
docker compose up -d --build
curl localhost:3004/health   # {"ok":true,"games":0}
```
Update later with `git pull && docker compose up -d --build`.

## 3. Reverse proxy
The proxy must forward WebSocket upgrades. Pick one.

### Caddy (automatic HTTPS, handles WebSockets with no extra config)
```
battleships.x4d.nl {
    reverse_proxy 127.0.0.1:3004
}
```

### nginx (+ certbot)
```nginx
map $http_upgrade $connection_upgrade { default upgrade; '' close; }

server {
    server_name battleships.x4d.nl;
    listen 443 ssl;   # certbot fills in the certificate lines

    location / {
        proxy_pass http://127.0.0.1:3004;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection $connection_upgrade;
        proxy_set_header Host $host;
        proxy_read_timeout 120s;   # server pings every 30s
    }
}
```

## Notes
- Game state is in memory. Restarting the container ends all running games; players see "Game not found".
- Abandoned games (nobody connected for 10 minutes) and games older than 24h are swept automatically.
- The client connects to `wss://<current host>/ws`, so no URL config is needed.
