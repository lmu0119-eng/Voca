// Cloudflare Worker: 앱 -> (이 서버) -> Claude API. API 키는 서버에만 둡니다.
// 배포 후 Settings > Variables 에 비밀값 2개를 등록하세요: ANTHROPIC_API_KEY, APP_TOKEN
const PROMPT = '이 사진은 영어 단어 시험지 또는 단어장입니다. 영어 단어(숙어 포함)와 한국어 뜻을 모두 추출해 JSON 배열로만 답하세요. 형식: [{"e":"apple","k":"사과"}]. 뜻이 없으면 k는 빈 문자열. 사진에 보이는 순서를 지키고 설명이나 코드블록은 쓰지 마세요.';

export default {
  async fetch(req, env) {
    const cors = {
      'access-control-allow-origin': '*',
      'access-control-allow-headers': 'content-type,x-app-token',
      'access-control-allow-methods': 'POST,OPTIONS',
    };
    const json = (o, status = 200) =>
      new Response(JSON.stringify(o), { status, headers: { ...cors, 'content-type': 'application/json' } });
    if (req.method === 'OPTIONS') return new Response(null, { headers: cors });
    if (req.method !== 'POST') return json({ ok: true });
    if (req.headers.get('x-app-token') !== env.APP_TOKEN) return json({ error: 'unauthorized' }, 401);

    let image;
    try { ({ image } = await req.json()); } catch { return json({ error: 'bad json' }, 400); }
    if (!image || image.length > 6_000_000) return json({ error: 'bad image' }, 400);

    const r = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'x-api-key': env.ANTHROPIC_API_KEY,
        'anthropic-version': '2023-06-01',
        'content-type': 'application/json',
      },
      body: JSON.stringify({
        model: 'claude-sonnet-5-5',
        max_tokens: 4000,
        messages: [{ role: 'user', content: [
          { type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data: image } },
          { type: 'text', text: PROMPT },
        ] }],
      }),
    });
    const j = await r.json();
    if (!r.ok) return json({ error: j }, 502);
    const text = (j.content || []).filter(c => c.type === 'text').map(c => c.text).join('');
    return json({ text });
  },
};
