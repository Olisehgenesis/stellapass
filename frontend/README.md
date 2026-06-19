# Frontend

## Circuit assets

The frontend uses circuit artifacts from the public assets folder so the proof flow is driven by static files rather than a split runtime setup.

### Sync artifacts

Run the following whenever the circuit build output changes:

```bash
npm run sync:circuits
```

This copies the compiled files from the circuits build directory into the frontend public assets folder.
