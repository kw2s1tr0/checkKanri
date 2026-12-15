import '../css/common.css'
import '../../views/check/index.client'

// Collect every view stylesheet, including styles used only by SSR.
import.meta.glob('../../views/**/*.module.css', { eager: true })
