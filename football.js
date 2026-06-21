// api/football.js
//
// Das ist eine Vercel Serverless Function. Sie läuft NICHT im Browser,
// sondern auf Vercels Server – deshalb greift hier keine CORS-Sperre,
// und dein API-Key bleibt geheim (steht nur als Umgebungsvariable auf
// Vercel, niemals im Browser-Code).
//
// Dein React-Artifact ruft stattdessen DIESE Funktion auf, z.B.:
//   https://dein-projekt.vercel.app/api/football?endpoint=/fixtures&league=1&season=2026
//
// Diese Funktion leitet die Anfrage an API-Football weiter und schickt
// die Antwort mit einem CORS-Header zurück, sodass dein Artifact sie lesen darf.

export default async function handler(req, res) {
  // CORS-Header setzen, damit dein Artifact (egal von welcher Domain) antworten darf
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "GET, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");

  // Browser schickt vor der echten Anfrage oft eine "OPTIONS" Preflight-Anfrage.
  // Die müssen wir einfach mit "OK" beantworten.
  if (req.method === "OPTIONS") {
    return res.status(200).end();
  }

  if (req.method !== "GET") {
    return res.status(405).json({ error: "Nur GET-Anfragen erlaubt." });
  }

  const API_KEY = process.env.API_FOOTBALL_KEY;
  if (!API_KEY) {
    return res.status(500).json({
      error: "API_FOOTBALL_KEY ist nicht gesetzt. Trag ihn in den Vercel Projekt-Einstellungen unter 'Environment Variables' ein.",
    });
  }

  // ?endpoint=/fixtures sagt uns, welchen API-Football-Endpunkt wir aufrufen sollen
  const { endpoint, ...otherParams } = req.query;

  if (!endpoint) {
    return res.status(400).json({
      error: "Parameter 'endpoint' fehlt. Beispiel: ?endpoint=/fixtures&league=1&season=2026",
    });
  }

  // Erlaubt nur bekannte, sichere Endpunkte – verhindert Missbrauch des Proxys
  const ALLOWED_ENDPOINTS = ["/fixtures", "/fixtures/statistics", "/leagues", "/odds", "/odds/live"];
  if (!ALLOWED_ENDPOINTS.includes(endpoint)) {
    return res.status(400).json({ error: `Endpunkt '${endpoint}' ist nicht erlaubt.` });
  }

  try {
    const url = new URL(`https://v3.football.api-sports.io${endpoint}`);
    Object.entries(otherParams).forEach(([key, value]) => {
      url.searchParams.set(key, value);
    });

    const apiResponse = await fetch(url.toString(), {
      headers: { "x-apisports-key": API_KEY },
    });

    const data = await apiResponse.json();

    // Cache für 60 Sekunden auf Vercels Edge-Netzwerk, schont dein Tageslimit
    // wenn z.B. mehrere Browser-Tabs gleichzeitig pollen
    res.setHeader("Cache-Control", "s-maxage=60, stale-while-revalidate=30");

    return res.status(apiResponse.status).json(data);
  } catch (error) {
    return res.status(500).json({ error: "Proxy-Fehler: " + error.message });
  }
}
