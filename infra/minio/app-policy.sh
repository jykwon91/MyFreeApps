# shellcheck shell=bash
# The MinIO policy an app's own access key gets. Source it; don't run it.
#
# Every app shares one MinIO, so the key is the only thing between one app's files
# and another's. MinIO's built-in policies (readwrite, readonly, ...) cover every
# bucket; test_infra_minio_app_policy.py fails if a script attaches one.

# app_policy_name <app-slug>
app_policy_name() { echo "app-$1"; }

# app_policy_json <bucket> <shared-bucket> <yes|no>
#
# Everything platform_shared.core.storage does, in the app's own bucket. In the
# bucket holding the Support page's figures: read, and write only for the one app
# that records them (TRANSPARENCY_PRIMARY). ListBucket there is what makes a
# missing object answer "not found" rather than "access denied".
app_policy_json() {
  local bucket="$1" shared="$2" writes_shared="$3"
  local shared_objects='"s3:GetObject"'
  local shared_bucket='"s3:GetBucketLocation", "s3:ListBucket"'
  if [ "$writes_shared" = yes ]; then
    shared_objects='"s3:GetObject", "s3:PutObject", "s3:DeleteObject"'
    shared_bucket='"s3:CreateBucket", "s3:GetBucketLocation", "s3:ListBucket"'
  fi
  cat <<JSON
{
  "Version": "2012-10-17",
  "Statement": [
    {
      "Effect": "Allow",
      "Action": ["s3:CreateBucket", "s3:GetBucketLocation", "s3:ListBucket", "s3:ListBucketMultipartUploads"],
      "Resource": ["arn:aws:s3:::$bucket"]
    },
    {
      "Effect": "Allow",
      "Action": ["s3:GetObject", "s3:PutObject", "s3:DeleteObject", "s3:AbortMultipartUpload", "s3:ListMultipartUploadParts"],
      "Resource": ["arn:aws:s3:::$bucket/*"]
    },
    {
      "Effect": "Allow",
      "Action": [$shared_bucket],
      "Resource": ["arn:aws:s3:::$shared"]
    },
    {
      "Effect": "Allow",
      "Action": [$shared_objects],
      "Resource": ["arn:aws:s3:::$shared/*"]
    }
  ]
}
JSON
}

# attached_policies <container> <access-key>: one name per line.
attached_policies() {
  docker exec "$1" mc --json admin user info local "$2" \
    | sed -n 's/.*"policyName": *"\([^"]*\)".*/\1/p' | tr ',' '\n'
}

# scope_app_user <container> <app-slug> <access-key> <bucket> <shared-bucket> <yes|no>
#
# Leaves the key with the app's own policy and no other. The new policy is attached
# before the old ones go, so a running app never loses access to its files.
# Needs an `mc` alias named `local` with root credentials.
scope_app_user() {
  local container="$1" slug="$2" access_key="$3" bucket="$4" shared="$5" writes_shared="$6"
  local policy attached name
  policy="$(app_policy_name "$slug")"
  app_policy_json "$bucket" "$shared" "$writes_shared" \
    | docker exec -i "$container" mc admin policy create local "$policy" /dev/stdin >/dev/null
  attached="$(attached_policies "$container" "$access_key")"
  if ! grep -qx "$policy" <<< "$attached"; then
    docker exec "$container" mc admin policy attach local "$policy" --user "$access_key" >/dev/null
  fi
  for name in $attached; do
    [ "$name" != "$policy" ] || continue
    docker exec "$container" mc admin policy detach local "$name" --user "$access_key" >/dev/null
  done
  attached="$(attached_policies "$container" "$access_key")"
  if [ "$attached" != "$policy" ]; then
    echo "ERROR: the key of $slug has these policies instead of only $policy: $attached" >&2
    return 1
  fi
}
