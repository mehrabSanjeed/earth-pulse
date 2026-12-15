// Water module (Member 2). These URLs start with /api/water.
import { Router } from 'express'
import { getVessel, listVessels } from './controller.js'

const router = Router()

router.get('/vessels', listVessels)
router.get('/vessels/:mmsi', getVessel)

export default router
