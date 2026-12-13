# Backups and restore

One set of scripts for every app, run on the server by a systemd timer per app.

| What | How |
|---|---|
| Database | `pg_dump` (custom format) inside the app's Postgres container, read back in full before it counts |
| Uploaded files | mirror of the app's bucket on the shared MinIO; changed and deleted files move to `history/<run>` |
| Off-server copy | `rclone` to `BACKUP_REMOTE`; the dump is downloaded again and compared |
| Retention | 30 days, on the server and off it, pruned only after a good run |
| Alerts | every run pings `BACKUP_PING_URL` on start, success and failure; a missing success ping is the alert for a run that never happened |
| Where | `/var/backups/myfreeapps/<app>/{db,files}` |

An app whose files are with an outside provider (a domain name as its
`MINIO_ENDPOINT`, e.g. Cloudflare R2) gets its database backed up only.

Not covered: the env files (`apps/<app>/.env`, `apps/<app>/backend/.env.docker`,
`infra/.env`). Keep a copy in a password manager: without `ENCRYPTION_KEY`, the
encrypted columns of a restored database can't be read.

## Set up (once per server)

1. `sudo apt-get install -y rclone`
2. Off-server storage, in a bucket separate from any the apps use:
   `sudo rclone config --config /etc/myfreeapps-backup.rclone.conf`
   Add an `s3` remote (for R2: provider `Cloudflare`, a token limited to that
   bucket, `no_check_bucket = true`), then a `crypt` remote on top of it, so the
   provider only ever holds encrypted data. **Save the crypt password and salt
   outside the server**, or the copies are useless when the server is gone.
3. A monitor: a free healthchecks.io project; copy its ping key. Checks named
   `<app>-backup` create themselves on the first run (period one day). Make sure
   the project has an email or other integration.
4. `sudo install -m 600 /srv/myfreeapps/infra/backup/backup.env.example /etc/myfreeapps-backup.env`,
   then set `BACKUP_REMOTE` (e.g. `offsite-crypt:`) and `BACKUP_PING_URL`.
5. `cd /srv/myfreeapps && sudo bash infra/backup/install.sh myjobhunter mybookkeeper`

## Check it

```bash
systemctl list-timers 'myfreeapps-backup@*'
systemctl --failed
journalctl -u myfreeapps-backup@myjobhunter -n 50
sudo bash infra/backup/restore.sh myjobhunter list
```

Run one now: `sudo systemctl start myfreeapps-backup@myjobhunter`.

## Restore

```bash
cd /srv/myfreeapps
# Prove the newest dump restores. Changes nothing. Do this monthly.
sudo bash infra/backup/restore.sh myjobhunter drill
# Make the app's data the dump's. The old database is kept, renamed.
sudo bash infra/backup/restore.sh myjobhunter replace /var/backups/myfreeapps/myjobhunter/db/<dump>
# Put back the uploaded files the bucket no longer has. One that exists is left
# alone; to replace a damaged one, delete it from the bucket first.
sudo bash infra/backup/restore.sh myjobhunter files
```

`replace` prints the name of the kept database. Once you are sure, remove it with
`docker exec <postgres container> dropdb -U <app> <that name>`.

## The server is gone

Do this before `install.sh`. A backup on a server that has not restored yet
refuses to run, so that an empty app never becomes the newest copy.

1. Rebuild the server, deploy the apps, restore the env files.
2. Recreate `/etc/myfreeapps-backup.rclone.conf` with the saved crypt password
   and salt, and `/etc/myfreeapps-backup.env`.
3. Fetch the backups, then `replace` and `files` as above:
   ```bash
   # First, so that only root can read what is fetched.
   sudo install -d -m 700 /var/backups/myfreeapps
   sudo rclone --config /etc/myfreeapps-backup.rclone.conf copy --metadata \
     <BACKUP_REMOTE>/myjobhunter /var/backups/myfreeapps/myjobhunter
   ```
4. Run `files` even if it restores nothing (it is what lets backups resume), then
   `install.sh`.
