// Node.js
// F8 pour lancer dans Visual Studio Code
// Analyse des dates de maj des fichiers
// et incrémentation les liens vers ces fichiers
// par une extension ?v=x+1
// mise à jour de la bdd
const fs = require('fs')
const path = require('path')
const fileNames = [
  'index.html',
  'generator.html',
  'js/generator.js',
  'js/qcmcam.js',
  'js/modules/display.js',
  'js/modules/groups.js',
  'js/modules/users.js',
  'js/modules/utils.js'
]
const { off } = require('process')
