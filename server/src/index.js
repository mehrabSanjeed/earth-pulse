// Starts the server.
if (!process.env.JWT_SECRET) {
  console.error('JWT_SECRET is not set. Copy .env.example to .env and fill it in.')
  process.exit(1)
}

// Imported after the check, because loading Prisma can read .env by itself.
const { app } = await import('./app.js')
const { startRecorder } = await import('./features/air/recorder.js')

const port = process.env.PORT || 3000
app.listen(port, (error) => {
  if (error) throw error // for example, the port is already in use
  console.log(`Earth Pulse server on http://localhost:${port}`)
  if (process.env.DATABASE_URL) startRecorder() // Air: saves where watched aircraft are, once a minute
  else console.warn('DATABASE_URL is not set; skipping the database-backed aircraft recorder')
})
