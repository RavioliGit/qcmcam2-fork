// [fork Primaria] «Crear con IA» sin conexión: la aplicación prepara unas
// instrucciones para copiarlas en cualquier IA (ChatGPT, Claude, Gemini…) y
// convierte la respuesta pegada en un cuestionario. Usa el formato
// QCMCam-Markdown de siempre (services/markdownQcm.ts), compatible con la web
// oficial. No se envía nada a ningún servidor.
import { compileMarkdownQcm, type ParsedQcm } from './markdownQcm'

export interface AiPromptOptions {
  topic: string
  level: string
  count: number
  extra: string
}

const PROMPT_ES = `Eres un asistente que prepara cuestionarios para QCMCam, una aplicación en la que la clase vota con tarjetas A, B, C y D.

Crea {count} preguntas de opción múltiple sobre: {topic}
Curso / nivel: {level}
{extra}
Responde SOLO con el cuestionario en el formato de abajo: sin explicaciones antes ni después y sin bloque de código.

# Título del cuestionario {colored}

## Enunciado de la primera pregunta
- [ ] Respuesta incorrecta
- [x] Respuesta correcta
- [ ] Respuesta incorrecta
- [ ] Respuesta incorrecta

## Enunciado de la segunda pregunta {timer=30}
- [x] Respuesta correcta
- [ ] Respuesta incorrecta
- [ ] Respuesta incorrecta

Reglas del formato:
- La primera línea es el título: «# » + título + « {colored}».
- Cada pregunta empieza por «## » seguido del enunciado en una sola línea. Si hace falta, puede haber una o dos líneas de texto debajo, antes de las respuestas.
- Entre 2 y 4 respuestas (nunca más de 4), cada una en su línea: «- [ ] » si es incorrecta, «- [x] » si es correcta.
- Exactamente una respuesta correcta por pregunta (salvo que se pida otra cosa).
- Cambia de posición la respuesta correcta: que no sea siempre la primera.
- Respuestas cortas, sin «A)», «B)» ni números delante.
- Matemáticas en LaTeX entre $…$, por ejemplo $\\frac{3}{4}$ o $7 \\times 8$.
- Opcional, al final del enunciado: {timer=30} para un tiempo en segundos, {shuffle=false} para no mezclar las respuestas (por ejemplo en Verdadero / Falso).
- Lenguaje claro y adecuado a la edad; las respuestas incorrectas deben ser creíbles.
- Sin imágenes ni tablas.`

const PROMPT_EN = `You prepare quizzes for QCMCam, an app where the class votes with A, B, C and D cards.

Create {count} multiple-choice questions about: {topic}
Grade / level: {level}
{extra}
Reply ONLY with the quiz in the format below: no explanations before or after and no code block.

# Quiz title {colored}

## First question
- [ ] Wrong answer
- [x] Right answer
- [ ] Wrong answer
- [ ] Wrong answer

## Second question {timer=30}
- [x] Right answer
- [ ] Wrong answer
- [ ] Wrong answer

Format rules:
- The first line is the title: "# " + title + " {colored}".
- Each question starts with "## " followed by the question on a single line. One or two extra lines of text may follow, before the answers.
- 2 to 4 answers (never more than 4), one per line: "- [ ] " if wrong, "- [x] " if right.
- Exactly one right answer per question (unless asked otherwise).
- Vary the position of the right answer.
- Short answers, without "A)", "B)" or numbers in front.
- Maths in LaTeX between $…$, e.g. $\\frac{3}{4}$ or $7 \\times 8$.
- Optional, at the end of the question line: {timer=30} for a time limit in seconds, {shuffle=false} to keep the answer order (e.g. True / False).
- Clear, age-appropriate language; wrong answers must be plausible.
- No images or tables.`

export function buildAiPrompt (options: AiPromptOptions, locale: string): string {
  const template = locale === 'es' ? PROMPT_ES : PROMPT_EN
  const topic = options.topic.trim() !== '' ? options.topic.trim() : (locale === 'es' ? '(escribe aquí el tema)' : '(write the topic here)')
  const level = options.level.trim() !== '' ? options.level.trim() : '-'
  const extra = options.extra.trim() !== '' ? options.extra.trim() + '\n' : ''
  const count = Number.isFinite(options.count) && options.count > 0 ? Math.min(50, Math.round(options.count)) : 10
  return template
    .replace('{count}', String(count))
    .replace('{topic}', topic)
    .replace('{level}', level)
    .replace('{extra}\n', extra)
}

/**
 * Limpia lo que devuelve una IA: quita bloques ```, texto antes del primer
 * título y espacios raros, y acepta «-[x]», «* [x]» o «- [X]».
 */
export function cleanAiMarkdown (raw: string): string {
  let text = raw.replace(/\r\n/g, '\n').replace(/ /g, ' ')
  text = text.replace(/^\s*```[a-zA-Z]*\s*$/gm, '')
  const lines = text.split('\n')
  const first = lines.findIndex(line => /^\s*#{1,2}\s/.test(line))
  const kept = first >= 0 ? lines.slice(first) : lines
  return kept
    .map(line => line.replace(/^\s*[*•]\s*\[/, '- [').replace(/^\s*-\s*\[\s*([xX]?)\s*]\s*/, (_m, x: string) => '- [' + (x === '' ? ' ' : 'x') + '] '))
    .join('\n')
    .trim() + '\n'
}

export interface AiParseResult {
  source: string
  parsed: ParsedQcm
  errors: string[]
}

export function parseAiMarkdown (raw: string): AiParseResult {
  const source = cleanAiMarkdown(raw)
  const parsed = compileMarkdownQcm(source)
  const errors: string[] = []
  parsed.questions.forEach((question, i) => {
    for (const error of question.errors) errors.push(String(i + 1) + ': ' + error)
  })
  return { source, parsed, errors }
}
