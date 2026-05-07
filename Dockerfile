FROM nginx:alpine

# Copy all static files into Nginx's default web root
COPY . /usr/share/nginx/html

# Remove the .claude tooling folder — it's not needed in production
RUN rm -rf /usr/share/nginx/html/.claude

# Custom Nginx config: serve index.html for /, proper MIME types, no-cache on HTML
RUN printf 'server {\n\
    listen 80;\n\
    root /usr/share/nginx/html;\n\
    index index.html;\n\
\n\
    # No-cache for HTML so updates are picked up immediately\n\
    location ~* \\.html$ {\n\
        add_header Cache-Control "no-cache, no-store, must-revalidate";\n\
    }\n\
\n\
    # Long-cache for JS/CSS/JSON (they are versioned by filename or forced-refresh)\n\
    location ~* \\.(js|css|json|png|jpg|svg|ico|woff2)$ {\n\
        add_header Cache-Control "public, max-age=86400";\n\
    }\n\
\n\
    # Fallback: always serve index.html (handles ?now= query params cleanly)\n\
    location / {\n\
        try_files $uri $uri/ /index.html;\n\
    }\n\
}\n' > /etc/nginx/conf.d/default.conf

EXPOSE 80
