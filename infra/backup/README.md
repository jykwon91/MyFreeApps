# Backups and restore

One set of scripts for every app, run on the server by a systemd timer per app.

| What | How |
|---|---|
| Database | `pg_dump` (custom format) inside the app's Postgres container, read back in full before it counts |
| Uploaded files | mirror of the app's bucket on the shared MinIO; changed and deleted files move to `history/<run>` |
| Off-server copy | `rclone` to `BACKUP_REMOTE`; the dump is downloaded again and compared |
| Retention | 30 days, on the server and off it, pruned only after a good run |
| Alerts | the `Backup check` GitHub workflow reads the server daily and keeps one issue open while any app has no good backup |
| Where | `/var/backups/myfreeapps/<app>/{db,files}` |

An app whose files are with an outside provider (a domain name as its
`MINIO_ENDPOINT`, e.g. Cloudflare R2) gets its database backed up only.

Not covered: the env files (`apps/<app>/.env`, `apps/<app>/backend/.env.docker`,
`infra/.env`). Keep a copy in a password manager: without `ENCRYPTION_KEY`, the
encrypted columns of a restored database can't be read.

## Which apps

Every app with a `postgres` service in its `docker-compose.yml`, unless its
`app.yaml` says `backup: false` (today only `mypizzatracker`, never deployed).
`install.sh` with no apps named, `check.sh` and the workflow all use that list,
so an app that was never installed is reported, not skipped.

## Set up (once per server)

1. `sudo apt-get install -y rclone`
2. Off-server storage, in a bucket separate from any the apps use:
   `sudo rclone config --config /etc/myfreeapps-backup.rclone.conf`
   Add an `s3` remote (for R2: provider `Cloudflare`, a token limited to that
   bucket, `no_check_bucket = true`), then a `crypt` remote on top of it, so the
   provider only ever holds encrypted data. **Save the crypt password and salt
   outside the server**, or the copies are useless when the server is gone.
   To skip this, set `BACKUP_REMOTE=none`: the backups then die with the server.
3. `sudo install -m 600 /srv/myfreeapps/infra/backup/backup.env.example /etc/myfreeapps-backup.env`,
   then set `BACKUP_REMOTE` (e.g. `offsite-crypt:`). Leave `BACKUP_PING_URL=none`.
4. `cd /srv/myfreeapps && sudo bash infra/backup/install.sh`

Installing `mybookkeeper` also retires `/etc/cron.d/mybookkeeper-backup`, the
cron from before it ran in containers. It is moved to
`/var/backups/myfreeapps/mybookkeeper/retired-legacy-cron`; its script and the
directory it wrote to are left alone.

Uploaded files are mirrored onto the same disk as the originals, and 30 dumps of
each database are kept there: watch `df -h /var/backups`.

## Monitoring

`.github/workflows/backup-check.yml` runs daily at 11:23 UTC (or by hand:
`gh workflow run backup-check.yml`). Over SSH, with the deploy workflows'
secrets, it runs `check.sh`, which changes nothing. An app fails when its timer
is not enabled, its newest dump is older than 26h, under 1024 bytes or does not
read back with `pg_restore --list`, or its last run failed. An unreachable
server fails too.

A failure turns the run red and opens one issue labelled `backup-monitor`
(later failures comment on it); the next good run closes it. The repository is
public, so the issue carries app names, ages and sizes only.

The SSH user must be root or able to `sudo -n bash`. GitHub turns scheduled
workflows off in a public repository after 60 days without activity.

## Check it

```bash
sudo bash /srv/myfreeapps/infra/backup/check.sh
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

`replace` needs Docker Compose 2.32.2 or later (`docker compose run --pull`).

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
