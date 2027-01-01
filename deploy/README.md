# Deployment

SpinPlan runs in the k3s cluster on the VPS. Every push to `main` that passes
all checks publishes an image to `ghcr.io/iweinzierl/spinplan` and writes its
tag to the generated `deploy` branch. Argo CD watches that branch and rolls out
the change. Never edit the `deploy` branch by hand; CI overwrites it.

To roll back, revert the change on `main`. Migrations only move forward, so a
revert must not expect an older schema.

## One-time setup

Nothing here belongs in Git, because it contains credentials.

1. Point the DNS record of the host in `app/ingress.yaml` to the VPS. The TLS
   certificate can only be issued once the name resolves.
2. Create the database on the VPS as the `postgres` user. `\password` asks for
   the password, so it does not end up in the shell history:

   ```sql
   CREATE ROLE spinplan LOGIN;
   \password spinplan
   CREATE DATABASE spinplan OWNER spinplan;
   REVOKE CONNECT ON DATABASE spinplan FROM PUBLIC;
   ```

   `pg_hba.conf` must allow `spinplan` to connect from the pod network.
3. Create the namespace and its two secrets:

   ```sh
   kubectl create namespace spinplan
   kubectl -n spinplan create secret generic spinplan-database --from-file=url=database-url.txt
   kubectl -n spinplan create secret docker-registry ghcr --docker-server=ghcr.io \
     --docker-username=iweinzierl --docker-password="$GHCR_READ_TOKEN"
   ```

   `database-url.txt` holds one line without a trailing newline:
   `postgres://spinplan:<password>@<host>:<port>/spinplan?sslmode=require`.
   Delete the file afterwards.
4. If the repository is private, give Argo CD read access to it.
5. Once the `deploy` branch exists, run
   `kubectl apply -f deploy/argocd/application.yaml`.

## Coach accounts

Create a coach, or change their password, on the VPS. The command asks for the
password without showing it. Changing a password ends the coach's sessions.

```sh
kubectl -n spinplan exec -it deploy/spinplan -- /spinplan set-password <email>
```
