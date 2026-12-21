FROM nginx:alpine
RUN sed -i "s/listen  *80;/listen 8120;/" /etc/nginx/conf.d/default.conf
COPY site/ /usr/share/nginx/html/
