// middleware/metrics.js
// Compte les requêtes et expose les statistiques sur /metrics pour Prometheus

const client = require('prom-client')

// Le "registre" contient toutes nos métriques
const register = new client.Registry()

// Métriques techniques de Node (mémoire, CPU...) : utiles dans Grafana pendant les tests de charge
//client.collectDefaultMetrics({ register, prefix: 'sentinel_' })

// 1. Nombre total de requêtes
const httpRequestsTotal = new client.Counter({
  name: 'sentinel_http_requests_total',
  help: 'Total number of HTTP requests',
  labelNames: ['method', 'route', 'status'],
  registers: [register]
})

// 2. Temps de réponse des requêtes
const httpRequestDuration = new client.Histogram({
  name: 'sentinel_http_request_duration_seconds',
  help: 'HTTP request duration in seconds',
  labelNames: ['method', 'route'],
  buckets: [0.005, 0.01, 0.05, 0.1, 0.5, 1, 5],
  registers: [register]
})

// 3. Tentatives de connexion (réussies / ratées)
const authAttemptsTotal = new client.Counter({
  name: 'sentinel_auth_attempts_total',
  help: 'Total number of login attempts',
  labelNames: ['result'],
  registers: [register]
})

// Donne le "modèle" de la route (ex : /tickets/:id) au lieu du chemin exact (/tickets/42)
// Sinon un scan de 10 000 URLs créerait 10 000 compteurs différents
function getRoute (req) {
  if (!req.route) return 'unmatched' // aucune route trouvée (404)
  let route = req.baseUrl + req.route.path
  if (route.length > 1 && route.endsWith('/')) route = route.slice(0, -1)
  return route
}

// Middleware : mesure chaque requête
function metricsMiddleware (req, res, next) {
  const stopTimer = httpRequestDuration.startTimer() // lance le chronomètre

  res.on('finish', () => {
    const route = getRoute(req)

    httpRequestsTotal.inc({ method: req.method, route, status: String(res.statusCode) })
    stopTimer({ method: req.method, route }) // arrête le chronomètre

    // Login : on regarde où la redirection envoie (comme dans le logger)
    if (req.method === 'POST' && route === '/login') {
      const location = res.getHeader('Location') || ''
      if (location.startsWith('/login?error')) authAttemptsTotal.inc({ result: 'failure' })
      if (location === '/dashboard') authAttemptsTotal.inc({ result: 'success' })
    }
  })

  next()
}

// Page /metrics : renvoie toutes les métriques au format Prometheus
async function metricsHandler (req, res) {
  res.set('Content-Type', register.contentType)
  res.send(await register.metrics())
}

module.exports = { metricsMiddleware, metricsHandler }