// Record only the host version, including changes during CLI startup.
process.on('exit', () => console.error('DSH_VERSION=' + JSON.stringify(process.env.DSH_VERSION ?? null)))
