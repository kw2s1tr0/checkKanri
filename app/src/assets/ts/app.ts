import '../css/common.css'

// Collect view styles and browser scripts without per-view entry registration.
import.meta.glob('../../views/**/*.module.css', { eager: true })
import.meta.glob('../../views/**/*.client.ts', { eager: true })
