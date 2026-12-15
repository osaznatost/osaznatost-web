A="https://portal.registryagency.bg/CR/api/Deeds"
UA="osaznatost-bot/1.0 (+https://osaznatost.pavlin140.workers.dev)"
for p in "203896409" "SubjectInFields?name=%D0%9C%D0%98%D0%9B%D0%95%D0%92%D0%90%20%D0%94%D0%98%D0%9C%D0%98%D0%A2%D0%A0%D0%9E%D0%92%D0%90%20%D0%92%D0%9B%D0%90%D0%94%D0%9A%D0%9E%D0%92%D0%90&searchInHistory=true&type=1" "SubjectInFields?name=%D0%9C%D0%98%D0%9B%D0%95%D0%92%D0%90%20%D0%94%D0%98%D0%9C%D0%98%D0%A2%D0%A0%D0%9E%D0%92%D0%90%20%D0%92%D0%9B%D0%90%D0%94%D0%9A%D0%9E%D0%92%D0%90&searchInHistory=true&type=1&page=2" "SubjectInFields?name=%D0%92%D0%9B%D0%90%D0%94%D0%9A%D0%9E%D0%92%D0%90&searchInHistory=true&type=1"; do
  sleep 6; echo "Q $p"; curl -s -m 90 -A "$UA" -H "Accept: application/json" -w "\nCODE %{http_code}\n" "$A/$p" | head -c 2500; echo
done
