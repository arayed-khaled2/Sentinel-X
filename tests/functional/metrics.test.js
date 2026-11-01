// tests/functional/metrics.test.js
// Vérifie l'endpoint /metrics (format Prometheus et valeurs des compteurs).

const request = require('supertest')
const { createTestApp, ADMIN } = require('./helpers')

let app

beforeAll(() => {
  jest.spyOn(console, 'log').mockImplementation(() => {})
  app = createTestApp().app
})

// Récupère la valeur d'une ligne de /metrics, ou 0 si elle n'existe pas encore
async function metricValue (line) {
  const res = await request(app).get('/metrics')
  const found = res.text.split('\n').find(l => l.startsWith(line + ' '))
  return found ? Number(found.split(' ').pop()) : 0
}

describe('/metrics', () => {
  test('répond 200 au format texte Prometheus', async () => {
    const res = await request(app).get('/metrics')
    expect(res.status).toBe(200)
    expect(res.headers['content-type']).toContain('text/plain')
    expect(res.headers['content-type']).toContain('version=0.0.4')
  })

  test('expose les 3 métriques du contrat avec leur type', async () => {
    const res = await request(app).get('/metrics')
    expect(res.text).toContain('# TYPE sentinel_http_requests_total counter')
    expect(res.text).toContain('# TYPE sentinel_http_request_duration_seconds histogram')
    expect(res.text).toContain('# TYPE sentinel_auth_attempts_total counter')
  })

  test('chaque ligne respecte le format Prometheus', async () => {
    await request(app).get('/login')
    const res = await request(app).get('/metrics')
    const lines = res.text.split('\n').filter(l => l !== '' && !l.startsWith('#'))
    const format = /^[a-zA-Z_:][a-zA-Z0-9_:]*(\{[^}]*\})? [0-9eE.+-]+$|^[a-zA-Z_:][a-zA-Z0-9_:]*(\{[^}]*\})? (\+Inf|-Inf|NaN)$/
    for (const line of lines) expect(line).toMatch(format)
  })
})

describe('Compteurs', () => {
  test('une requête augmente sentinel_http_requests_total de 1', async () => {
    const line = 'sentinel_http_requests_total{method="GET",route="/login",status="200"}'
    const before = await metricValue(line)
    await request(app).get('/login')
    expect(await metricValue(line)).toBe(before + 1)
  })

  test('les URL inconnues sont regroupées sous route="unmatched"', async () => {
    await request(app).get('/scan-1')
    await request(app).get('/scan-2')
    const res = await request(app).get('/metrics')
    expect(res.text).toContain('route="unmatched",status="404"')
    expect(res.text).not.toContain('/scan-1')
  })

  test('les routes avec paramètre utilisent le modèle (/tickets/:id)', async () => {
    const agent = request.agent(app)
    await agent.post('/login').type('form').send(ADMIN)
    await agent.get('/tickets/1')
    await agent.get('/tickets/2')
    const res = await request(app).get('/metrics')
    expect(res.text).toContain('route="/tickets/:id"')
    expect(res.text).not.toContain('route="/tickets/1"')
  })

  test('un login raté augmente sentinel_auth_attempts_total{result="failure"}', async () => {
    const line = 'sentinel_auth_attempts_total{result="failure"}'
    const before = await metricValue(line)
    await request(app).post('/login').type('form').send({ email: ADMIN.email, password: 'x' })
    expect(await metricValue(line)).toBe(before + 1)
  })

  test('un login réussi augmente sentinel_auth_attempts_total{result="success"}', async () => {
    const line = 'sentinel_auth_attempts_total{result="success"}'
    const before = await metricValue(line)
    await request(app).post('/login').type('form').send(ADMIN)
    expect(await metricValue(line)).toBe(before + 1)
  })

  test('le temps de réponse est mesuré dans l\'histogramme', async () => {
    await request(app).get('/login')
    const res = await request(app).get('/metrics')
    expect(res.text).toMatch(/sentinel_http_request_duration_seconds_count\{method="GET",route="\/login"\} [1-9]/)
  })
})