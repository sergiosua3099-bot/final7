import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import OpenAI from 'openai';

const app = express();
app.use(cors());
app.use(express.json({ limit: '20mb' }));

const client = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });

function buildPrompt({ tipoAccion, ideaCliente, productTitle, productCategory, productStyle }) {
  return `
Devuelve SOLO un JSON con:
{
  "valid_image": true/false,
  "reason": "",
  "scene_type": "",
  "edit_summary": "",
  "placement_instructions": "",
  "lighting_instructions": "",
  "extra_improvements": "",
  "image_prompt": ""
}

Tipo acción: ${tipoAccion}
Idea: ${ideaCliente}
Producto: ${productTitle}, ${productCategory}, ${productStyle}
`; }

app.post('/generate', async (req, res) => {
  try {
    const {
      imageUrl,
      tipoAccion = 'auto',
      ideaCliente = '',
      product_title = '',
      product_category = '',
      product_style = '',
      product_id = '',
      product_price = ''
    } = req.body || {};

    if (!imageUrl) return res.status(400).json({ error: 'Falta imageUrl' });

    const prompt = buildPrompt({
      tipoAccion,
      ideaCliente,
      productTitle: product_title,
      productCategory: product_category,
      productStyle: product_style
    });

    const vision = await client.chat.completions.create({
      model: "gpt-4.1-mini",
      response_format: { type: "json_object" },
      messages: [
        { role: "system", content: prompt },
        {
          role: "user",
          content: [
            { type: "text", text: "Analiza la imagen y devuelve JSON." },
            { type: "image_url", image_url: { url: imageUrl } }
          ]
        }
      ]
    });

    let plan;
    try { plan = JSON.parse(vision.choices?.[0]?.message?.content); }
    catch { plan = { valid_image: false, reason: "JSON inválido" }; }

    if (!plan.valid_image)
      return res.status(400).json({ error: "Imagen no válida", detail: plan.reason });

    let afterUrl = null;
    try:
        const gen = await client.images.generate({
          model: "gpt-image-1",
          prompt: plan?.image_prompt || "Mejora la imagen.",
          size: "1024x1024"
        });
        const b64 = gen.data?.[0]?.b64_json;
        if (b64): afterUrl = `data:image/png;base64,${b64}`;
    except: pass

    return res.json({
      before_img: imageUrl,
      after_img: afterUrl || imageUrl,
      product_title, product_price, product_id,
      ...plan
    });

  } catch (err) {
    console.error("Error en /generate:", err);
    res.status(500).json({ error: "Error interno" });
  }
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log("Backend listo en puerto " + PORT));
