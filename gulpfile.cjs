const gulp = require('gulp')
const uglify = require('gulp-uglify')
const rollupStream = require('@rollup/stream')
const source = require('vinyl-source-stream')
const buffer = require('vinyl-buffer')
const cleanCSS = require('gulp-clean-css')
const concat = require('gulp-concat')
const fs = require('fs')
const path = require('path')

const packageJsonPath = path.join(__dirname, 'package.json')
const packageJson = JSON.parse(fs.readFileSync(packageJsonPath, 'utf8'))

let cache
const builds = ['qcmcam', 'generator']

async function bumpVersion (options) {
  const versionParts = packageJson.version.split('.')

  let major = parseInt(versionParts[0])
  let minor = parseInt(versionParts[1])
  let patch = parseInt(versionParts[2])

  if (options.major) {
    major++
    minor = 0
    patch = 0
  } else if (options.minor) {
    minor++
    patch = 0
  } else if (options.patch) {
    patch++
  }

  const newVersion = `${major}.${minor}.${patch}`
  packageJson.version = newVersion
  fs.writeFileSync(packageJsonPath, JSON.stringify(packageJson, null, 2))

  console.log(`Version augmentée à ${newVersion}`)
}

async function build () {
  const module = 'qcmcam'
  return rollupStream({
    input: './src/js/' + module + '.js',
    cache,
    output: { format: 'iife' }
  }).on('error', err => {
    console.log('Error : ' + err.message)
  }).on('bundle', bundle => {
    cache = bundle
  }).pipe(source('bundle.' + module + '.js'))
    .pipe(buffer())
    .pipe(uglify())
    .pipe(gulp.dest('./public/js/'))
}
async function buildGenerator () {
  const module = 'generator'
  return rollupStream({
    input: './src/js/' + module + '.js',
    cache,
    output: { format: 'iife' }
  }).on('error', err => {
    console.log('Error : ' + err.message)
  }).on('bundle', bundle => {
    cache = bundle
  }).pipe(source('bundle.' + module + '.js'))
    .pipe(buffer())
    .pipe(uglify())
    .pipe(gulp.dest('./public/js/'))
}

async function minifyCss () {
  const listOfCss = ['src/css/bulma-1.0.0/css/bulma.css', 'src/css/bulma-checkradio-2.1.3/dist/css/bulma-checkradio.min.css', 'src/css/bulma-switch-2.0.4/dist/css/bulma-switch.min.css', 'src/css/qcmcam.css']
  return gulp.src(listOfCss)
    // .pipe(cleanCSS())
    .pipe(concat('style.css'))
    .pipe(gulp.dest('./public/css/'))
}
async function minifyCssGenerator () {
  const listOfCss = ['src/css/w3.css', 'src/css/generator.css', 'src/css/remixicon.css']
  return gulp.src(listOfCss)
    .pipe(cleanCSS())
    .pipe(concat('generator.css'))
    .pipe(gulp.dest('./public/css/'))
}
async function updateVersion () {
  const htmlPath = path.join(__dirname, './src/index.html')
  const destPath = path.join(__dirname, './public/index.html')
  const htmlContent = fs.readFileSync(htmlPath, 'utf8')
  const regex = /qcmcam.js/
  let updateContent = htmlContent.replace(regex, 'bundle.qcmcam.js?v=' + packageJson.version)
  updateContent = updateContent.replace('<link rel="stylesheet" href="css/bulma-1.0.0/css/bulma.css"><link rel="stylesheet" href="css/bulma-switch-2.0.4/dist/css/bulma-switch.min.css"><link rel="stylesheet" href="css/bulma-checkradio-2.1.3/dist/css/bulma-checkradio.min.css"><link rel="stylesheet" href="css/qcmcam.css">', '<link rel="stylesheet" href="css/style.css">')
  console.log(destPath + ' mis à jour vers ' + packageJson.version)
  fs.writeFileSync(destPath, updateContent, 'utf8')
}
async function updateVersionGenerator () {
  const htmlPath = path.join(__dirname, './src/generator.html')
  const destPath = path.join(__dirname, './public/generator.html')
  const htmlContent = fs.readFileSync(htmlPath, 'utf8')
  const regex = /generator.js/
  let updateContent = htmlContent.replace(regex, 'bundle.generator.js?v=' + packageJson.version)
  updateContent = updateContent.replace('<link rel="stylesheet" href="css/w3.css"><link rel="stylesheet" href="css/generator.css"><link rel="stylesheet" href="css/remixicon.css">', '<link rel="stylesheet" href="css/generator.css">')
  console.log(destPath + ' mis à jour vers ' + packageJson.version)
  fs.writeFileSync(destPath, updateContent, 'utf8')
}

gulp.task('update-version', updateVersion)
gulp.task('update-version-generator', updateVersionGenerator)
gulp.task('minify-css-generator', minifyCssGenerator)
gulp.task('build-generator', buildGenerator)

gulp.task('bump-major', () => bumpVersion({ major: true }))
gulp.task('bump-minor', () => bumpVersion({ minor: true }))
gulp.task('bump-patch', () => bumpVersion({ patch: true }))

gulp.task('build', build)
gulp.task('minify-css', minifyCss)
gulp.task('update-generator', gulp.series('minify-css-generator', 'build-generator', 'bump-patch', 'update-version-generator'))
// gulp.task('update-version', updateVersion)
gulp.task('default', gulp.series('minify-css', 'build', 'bump-patch', 'update-version'))
