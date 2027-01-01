FROM postgres:17-alpine
RUN apk add --no-cache aws-cli
WORKDIR /opt/saptech
COPY ops/backup.sh /opt/saptech/backup.sh
RUN chmod 0500 /opt/saptech/backup.sh
ENTRYPOINT ["/bin/sh", "-c"]
CMD ["echo '0 2 * * * /bin/sh /opt/saptech/backup.sh >> /proc/1/fd/1 2>&1' > /etc/crontabs/root && crond -f -l 2"]
