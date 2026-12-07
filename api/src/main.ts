import { createApplication } from './composition'
import { getPort } from './config/application'

const app = createApplication()
const port = getPort()

app.listen(port, () => {
  console.log(`API rodando em http://localhost:${port}`)
})
