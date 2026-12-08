// [fork Primaria] Textos añadidos por el fork. Se mantienen en un módulo aparte
// para no tocar los diccionarios originales y facilitar la fusión con el proyecto
// original. Idioma de referencia del fork: español.
export default {
  // QCMEdition.svelte
  'fork.editor.newQuestion': 'Nueva pregunta',
  'fork.editor.duplicateTitle': 'Duplicar la pregunta (Ctrl+D)',
  'fork.editor.collapseTitle': 'Plegar / desplegar (Alt+C)',
  'fork.editor.collapseAll': 'Plegar todas',
  'fork.editor.expandAll': 'Desplegar todas',
  'fork.editor.previewTitle': 'Ver como diapositiva (Alt+P)',
  'fork.editor.warning.noCorrect': 'Sin respuesta correcta',
  'fork.editor.warning.emptyAnswer': 'Respuesta vacía',
  'fork.editor.warning.oneAnswer': 'Solo una respuesta',
  'fork.editor.emptyQuestion': '(pregunta sin texto)',
  'fork.editor.shortcuts.button': 'Atajos',
  'fork.editor.shortcuts.title': 'Atajos de teclado del editor',
  'fork.editor.shortcuts.newQuestion': 'Nueva pregunta al final',
  'fork.editor.shortcuts.duplicate': 'Duplicar la pregunta activa',
  'fork.editor.shortcuts.move': 'Subir / bajar la pregunta activa',
  'fork.editor.shortcuts.correct': 'Marcar como correcta la respuesta A, B, C o D',
  'fork.editor.shortcuts.collapse': 'Plegar / desplegar la pregunta activa',
  'fork.editor.shortcuts.preview': 'Ver la pregunta activa como diapositiva',
  'fork.editor.shortcuts.close': 'Cerrar la vista previa',
  'fork.editor.shortcuts.formula': 'Fórmulas: botón √ de la barra para insertar; clic en una fórmula para cambiar su tamaño',
  'fork.editor.insertImage': 'Insertar imagen en el enunciado (se reduce automáticamente)',
  'fork.editor.darkMode': 'Editor oscuro',
  // Vista previa
  'fork.preview.close': 'Cerrar',
  'fork.preview.showCorrect': 'Mostrar respuesta correcta',
  'fork.preview.prev': 'Anterior',
  'fork.preview.next': 'Siguiente',
  // Ajustes de diapositivas
  'fork.slides.title': 'Diapositivas',
  'fork.slides.theme': 'Estilo',
  'fork.slides.theme.classic': 'Clásico (original)',
  'fork.slides.theme.primaria': 'Primaria (colores y letra grande)',
  'fork.slides.textScale': 'Tamaño del texto',
  'fork.slides.dark': 'Fondo oscuro en las diapositivas',
  'fork.slides.shapes': 'Mostrar formas ▲●■◆ junto a las letras (ayuda a alumnos daltónicos)',
  // Fórmulas y tamaño de texto (CKEditor)
  'fork.font.tiny': 'Muy pequeño',
  'fork.font.small': 'Pequeño',
  'fork.font.big': 'Grande',
  'fork.font.huge': 'Muy grande',
  'fork.math.size': 'Tamaño de la fórmula',
  'fork.math.size.small': 'Pequeña',
  'fork.math.size.normal': 'Normal',
  'fork.math.size.large': 'Grande',
  'fork.math.size.huge': 'Muy grande'
} as Record<string, string>
