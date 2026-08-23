const API_URL = 'http://localhost:5000'

export async function checkApiHealth() {
  const response = await fetch(`${API_URL}/api/health`)

  if (!response.ok) {
    throw new Error('BioQuery API is not responding')
  }

  return response.json()
}