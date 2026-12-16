// Land module (Member 3). These URLs start with /api/land.
import { Router } from 'express'
import { getAddress } from './controller.js'

const router = Router()

router.get('/address', getAddress)

export default router
