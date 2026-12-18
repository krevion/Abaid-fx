# Abaid FX

Premium Abaid FX events and reservation website.

## Local development

```bash
OWNER_PASSWORD='replace-with-the-owner-password' node server.js
```

Open `http://localhost:3000`.

## Render deployment

1. Create a new Web Service from this GitHub repository.
2. Set the build command to `npm install`.
3. Set the start command to `npm start`.
4. Add `OWNER_PASSWORD` as a secret environment variable.
5. Attach a 1 GB persistent disk mounted at `/var/data`.

The included `render.yaml` defines this Render configuration.
