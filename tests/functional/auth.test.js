// tests/functional/auth.test.js
// Tests de la connexion, de la déconnexion et des pages protégées.

const request = require('supertest')
const { createTestApp, loginAs, ADMIN } = require('./helpers')

let app

beforeAll(() => {
  jest.spyOn(console, 'log').mockImplementation(() => {}) // évite d'afficher chaque log JSON
  app = createTestApp().app
})

describe('Connexion', () => {
  test('GET / redirige vers /login', async () => {
    const res = await request(app).get('/')
    expect(res.status).toBe(302)
    expect(res.headers.location).toBe('/login')
  })

  test('GET /login affiche le formulaire', async () => {
    const res = await request(app).get('/login')
    expect(res.status).toBe(200)
    expect(res.text).toContain('<form method="POST" action="/login">')
  })

  test('POST /login avec le bon mot de passe redirige vers /dashboard', async () => {
    const res = await request(app).post('/login').type('form').send(ADMIN)
    expect(res.status).toBe(302)
    expect(res.headers.location).toBe('/dashboard')
    expect(res.headers['set-cookie']).toBeDefined() // une session est créée
  })

  test('POST /login avec un mauvais mot de passe renvoie vers /login?error=1', async () => {
    const res = await request(app).post('/login').type('form')
      .send({ email: ADMIN.email, password: 'mauvais' })
    expect(res.status).toBe(302)
    expect(res.headers.location).toBe('/login?error=1')
  })

  test('POST /login avec un email inconnu renvoie vers /login?error=1', async () => {
    const res = await request(app).post('/login').type('form')
      .send({ email: 'inconnu@supportdesk.local', password: 'x' })
    expect(res.headers.location).toBe('/login?error=1')
  })

  test('GET /login?error=1 affiche la page de connexion', async () => {
    const res = await request(app).get('/login?error=1')
    expect(res.status).toBe(200)
  })

  test('GET /login quand on est déjà connecté redirige vers /dashboard', async () => {
    const agent = await loginAs(app, ADMIN.email, ADMIN.password)
    const res = await agent.get('/login')
    expect(res.headers.location).toBe('/dashboard')
  })
})

describe('Pages protégées', () => {
  test.each(['/dashboard', '/tickets', '/profile', '/kb/', '/admin'])(
    'GET %s sans être connecté redirige vers /login',
    async (page) => {
      const res = await request(app).get(page)
      expect(res.status).toBe(302)
      expect(res.headers.location).toBe('/login')
    }
  )

  test('GET /dashboard une fois connecté affiche les statistiques', async () => {
    const agent = await loginAs(app, ADMIN.email, ADMIN.password)
    const res = await agent.get('/dashboard')
    expect(res.status).toBe(200)
  })
})

describe('Déconnexion', () => {
  test('GET /logout détruit la session', async () => {
    const agent = await loginAs(app, ADMIN.email, ADMIN.password)
    const logout = await agent.get('/logout')
    expect(logout.headers.location).toBe('/login')

    const after = await agent.get('/dashboard') // la session ne marche plus
    expect(after.headers.location).toBe('/login')
  })
})