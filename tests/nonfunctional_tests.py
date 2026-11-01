import argparse
import statistics
import time
from dataclasses import dataclass, field

import requests

DEFAULT_URL = "http://localhost:8080"


@dataclass
class TestResult:
    name: str
    passed: bool
    details: str


@dataclass
class TestReport:
    results: list = field(default_factory=list)

    def add(self, result):
        self.results.append(result)

    def print_summary(self):
        print("== Sentinel X - tests non fonctionnels ==")
        for result in self.results:
            status = "OK" if result.passed else "ECHEC"
            print(f"[{status}] {result.name} : {result.details}")
        total = len(self.results)
        passed = sum(1 for r in self.results if r.passed)
        print(f"Resultat global : {passed}/{total} tests reussis")


def measure_response_times(base_url, path, sample_size):
    durations = []
    for _ in range(sample_size):
        start = time.perf_counter()
        requests.get(base_url + path, timeout=5)
        durations.append(time.perf_counter() - start)
    return durations


def test_performance_login_page(base_url, report, sample_size=30, max_p95_ms=500):
    durations = measure_response_times(base_url, "/login", sample_size)
    durations_ms = sorted(d * 1000 for d in durations)
    p95_index = int(len(durations_ms) * 0.95) - 1
    p95 = durations_ms[max(p95_index, 0)]
    passed = p95 <= max_p95_ms
    details = f"p95 = {p95:.1f} ms sur {sample_size} requetes (seuil {max_p95_ms} ms)"
    report.add(TestResult("Performance - temps de reponse /login", passed, details))


def test_performance_metrics_endpoint(base_url, report, sample_size=20, max_p95_ms=300):
    durations = measure_response_times(base_url, "/metrics", sample_size)
    durations_ms = sorted(d * 1000 for d in durations)
    p95_index = int(len(durations_ms) * 0.95) - 1
    p95 = durations_ms[max(p95_index, 0)]
    passed = p95 <= max_p95_ms
    details = f"p95 = {p95:.1f} ms sur {sample_size} requetes (seuil {max_p95_ms} ms)"
    report.add(TestResult("Performance - temps de reponse /metrics", passed, details))


def test_availability_health(base_url, report):
    try:
        response = requests.get(base_url + "/login", timeout=5)
        passed = response.status_code == 200
        details = f"GET /login -> {response.status_code}"
    except requests.RequestException as exc:
        passed = False
        details = f"application injoignable : {exc}"
    report.add(TestResult("Disponibilite - application joignable", passed, details))


def test_availability_metrics_scrapable(base_url, report):
    try:
        response = requests.get(base_url + "/metrics", timeout=5)
        passed = response.status_code == 200 and "sentinel_http_requests_total" in response.text
        details = f"GET /metrics -> {response.status_code}, format Prometheus detecte : {'sentinel_http_requests_total' in response.text}"
    except requests.RequestException as exc:
        passed = False
        details = f"/metrics injoignable : {exc}"
    report.add(TestResult("Disponibilite - /metrics exploitable par Prometheus", passed, details))


def test_security_password_not_logged_in_response(base_url, report):
    response = requests.post(
        base_url + "/login",
        data={"email": "admin@supportdesk.local", "password": "Admin_123"},
        allow_redirects=False,
        timeout=5,
    )
    leaked = "Admin_123" in response.text
    report.add(
        TestResult(
            "Securite - mot de passe absent de la reponse HTTP",
            not leaked,
            "mot de passe trouve en clair dans la reponse" if leaked else "mot de passe absent de la reponse",
        )
    )


def test_security_session_cookie_httponly(base_url, report):
    response = requests.post(
        base_url + "/login",
        data={"email": "admin@supportdesk.local", "password": "Admin_123"},
        allow_redirects=False,
        timeout=5,
    )
    set_cookie = response.headers.get("Set-Cookie", "")
    passed = "HttpOnly" in set_cookie
    report.add(
        TestResult(
            "Securite - cookie de session en HttpOnly",
            passed,
            set_cookie if set_cookie else "pas de cookie de session recu",
        )
    )


def test_security_unauthenticated_access_blocked(base_url, report):
    session = requests.Session()
    response = session.get(base_url + "/tickets", allow_redirects=False, timeout=5)
    passed = response.status_code in (302, 401, 403)
    report.add(
        TestResult(
            "Securite - /tickets inaccessible sans authentification",
            passed,
            f"GET /tickets sans session -> {response.status_code}",
        )
    )


def run_all(base_url):
    report = TestReport()
    test_availability_health(base_url, report)
    test_availability_metrics_scrapable(base_url, report)
    test_performance_login_page(base_url, report)
    test_performance_metrics_endpoint(base_url, report)
    test_security_password_not_logged_in_response(base_url, report)
    test_security_session_cookie_httponly(base_url, report)
    test_security_unauthenticated_access_blocked(base_url, report)
    return report


def main():
    parser = argparse.ArgumentParser(description="Tests non fonctionnels Sentinel X")
    parser.add_argument("--url", default=DEFAULT_URL)
    args = parser.parse_args()
    report = run_all(args.url)
    report.print_summary()


if __name__ == "__main__":
    main()
