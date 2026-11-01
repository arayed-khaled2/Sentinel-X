import argparse
import random
import time
from dataclasses import dataclass, field

import requests

DEFAULT_URL = "http://localhost:8080"
DEFAULT_DURATION = 300
DEFAULT_RATE = 2.0

ACCOUNTS = [
    ("admin@supportdesk.local", "Admin_123"),
    ("jdupont@supportdesk.local", "User_123"),
    ("mmartin@supportdesk.local", "User_123"),
    ("kwhite@supportdesk.local", "User_123"),
]

KB_DOCS = ["vpn-guide.html", "password-policy.html", "badge-access-procedure.html"]


@dataclass
class TrafficStats:
    requests_sent: int = 0
    errors: int = 0
    status_codes: dict = field(default_factory=dict)

    def record(self, status_code):
        self.requests_sent += 1
        self.status_codes[status_code] = self.status_codes.get(status_code, 0) + 1
        if status_code >= 500:
            self.errors += 1


class SentinelUserSession:
    def __init__(self, base_url, stats):
        self.base_url = base_url
        self.stats = stats
        self.session = requests.Session()
        self.email, self.password = random.choice(ACCOUNTS)
        self.authenticated = False

    def request(self, method, path, **kwargs):
        url = self.base_url + path
        response = self.session.request(method, url, timeout=5, allow_redirects=False, **kwargs)
        self.stats.record(response.status_code)
        return response

    def login(self):
        response = self.request(
            "POST", "/login", data={"email": self.email, "password": self.password}
        )
        self.authenticated = response.status_code == 302 and response.headers.get("Location") == "/dashboard"
        return self.authenticated

    def browse_dashboard(self):
        self.request("GET", "/dashboard")

    def browse_tickets(self):
        status = random.choice([None, "open", "in_progress", "resolved", "closed"])
        params = {"status": status} if status else {}
        self.request("GET", "/tickets", params=params)

    def open_random_ticket(self):
        ticket_id = random.randint(1, 20)
        self.request("GET", f"/tickets/{ticket_id}")

    def search_tickets(self):
        term = random.choice(["printer", "vpn", "password", "network", "wifi"])
        self.request("POST", "/tickets/search", data={"search": term})

    def read_kb_article(self):
        doc = random.choice(KB_DOCS)
        self.request("GET", "/kb/view", params={"doc": doc})

    def view_profile(self):
        self.request("GET", "/profile")

    def logout(self):
        self.request("GET", "/logout")


def simulate_one_user(base_url, stats):
    user = SentinelUserSession(base_url, stats)
    if not user.login():
        return
    actions = [
        user.browse_dashboard,
        user.browse_tickets,
        user.open_random_ticket,
        user.search_tickets,
        user.read_kb_article,
        user.view_profile,
    ]
    for action in random.sample(actions, k=random.randint(2, len(actions))):
        action()
        time.sleep(random.uniform(0.1, 0.5))
    user.logout()


def run(base_url, duration_seconds, rate_per_second):
    stats = TrafficStats()
    interval = 1.0 / rate_per_second
    start = time.monotonic()
    next_tick = start
    while time.monotonic() - start < duration_seconds:
        simulate_one_user(base_url, stats)
        next_tick += interval
        sleep_for = next_tick - time.monotonic()
        if sleep_for > 0:
            time.sleep(sleep_for)
    return stats


def print_report(stats, duration_seconds, rate_per_second, base_url):
    print("== Sentinel X - rapport de trafic realiste ==")
    print(f"Cible         : {base_url}")
    print(f"Outil         : requests (Python), un utilisateur simule par tick")
    print(f"Volume cible  : {rate_per_second} utilisateurs/s")
    print(f"Duree         : {duration_seconds} s")
    print(f"Requetes envoyees : {stats.requests_sent}")
    print(f"Erreurs 5xx       : {stats.errors}")
    print("Repartition des codes HTTP :")
    for code in sorted(stats.status_codes):
        print(f"  {code} : {stats.status_codes[code]}")


def main():
    parser = argparse.ArgumentParser(description="Trafic realiste Sentinel X")
    parser.add_argument("--url", default=DEFAULT_URL)
    parser.add_argument("--duration", type=int, default=DEFAULT_DURATION)
    parser.add_argument("--rate", type=float, default=DEFAULT_RATE)
    args = parser.parse_args()
    stats = run(args.url, args.duration, args.rate)
    print_report(stats, args.duration, args.rate, args.url)


if __name__ == "__main__":
    main()
