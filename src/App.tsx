import AuthGate from './components/AuthGate'
import { useHash } from './hooks/useHash'
import { useBackground } from './lib/background'
import HomePage from './pages/HomePage'
import RoomPage from './pages/RoomPage'
import WhispersPage from './pages/WhispersPage'
import WhisperPage from './pages/WhisperPage'
import AiSpike from './spike/AiSpike'

export default function App() {
  const hash = useHash()
  const background = useBackground()

  // The AI spike is for development builds only. It is not reachable in production.
  if (import.meta.env.DEV && hash === '#spike') {
    return (
      <div className="min-h-screen bg-night">
        <AiSpike />
      </div>
    )
  }

  return (
    <div className="min-h-screen" style={{ background: background.css }}>
      <AuthGate>
        {(session) => {
          if (hash === '#whispers') return <WhispersPage session={session} />
          const whisper = /^#whisper\/([A-Za-z0-9]+)$/.exec(hash)
          if (whisper) return <WhisperPage id={whisper[1]} session={session} />
          const room = /^#room\/([A-Za-z0-9]+)(\/demo)?$/.exec(hash)
          return room ? <RoomPage roomId={room[1]} session={session} demo={!!room[2]} /> : <HomePage session={session} />
        }}
      </AuthGate>
    </div>
  )
}
