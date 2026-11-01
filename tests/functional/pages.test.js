// tests/functional/pages.test.js
// Tests du profil, de la base de connaissances et des pages inconnues.

const request = require('supertest')
const { createTestApp, loginAs, USER } = require('./helpers')

let app
let agent

beforeAll(async () => {
  jest.spyOn(console, 'log').mockImplementation(() => {})
  app = createTestApp().app
  agent = await loginAs(app, USER.email, USER.password)
})

describe('Profil', () => {
  test('GET /profile affiche le profil', async () => {
    const res = await agent.get('/profile')
    expect(res.status).toBe(200)
  })

  test('POST /profile modifie le nom affiché', async () => {
    const res = await agent.post('/profile').type('form').send({ display_name: 'Jean Test', theme: 'dark' })
    expect(res.headers.location).toBe('/profile')

    const page = await agent.get('/profile')
    expect(page.text).toContain('Jean Test')
  })

  test('POST /profile sans valeurs remet les valeurs par défaut', async () => {
    const res = await agent.post('/profile').type('form').send({})
    expect(res.status).toBe(302)
  })
})

describe('Base de connaissances', () => {
  // /kb redirige d'abord vers /kb/ (301) car le dossier public/kb existe :
  // express.static répond avant la route. Le navigateur suit la redirection.
  test('GET /kb redirige vers /kb/', async () => {
    const res = await agent.get('/kb')
    expect(res.status).toBe(301)
    expect(res.headers.location).toBe('/kb/')
  })

  test('GET /kb/ liste les documents', async () => {
    const res = await agent.get('/kb/')
    expect(res.status).toBe(200)
    expect(res.text).toContain('vpn-guide.html')
  })

  test('GET /kb/view?doc=vpn-guide.html affiche le document', async () => {
    const res = await agent.get('/kb/view?doc=vpn-guide.html')
    expect(res.status).toBe(200)
  })

  test('GET /kb/view avec un document inexistant renvoie 404', async () => {
    const res = await agent.get('/kb/view?doc=inexistant.html')
    expect(res.status).toBe(404)
  })
})

describe('Pages inconnues', () => {
  test('GET /nimportequoi renvoie 404', async () => {
    const res = await request(app).get('/nimportequoi')
    expect(res.status).toBe(404)
  })
})