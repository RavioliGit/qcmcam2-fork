// Déclaration de types locale minimale pour le paquet `qrcode`, plutôt que
// @types/qrcode : ce dernier commence par `/// <reference types="node" />`, ce qui
// pollue les globales du projet avec les types Node (setInterval/setTimeout
// redéfinis en NodeJS.Timeout au lieu du number attendu côté navigateur — cf.
// commentaire sur "types": [] dans tsconfig.json, qui ne suffit pas seul à bloquer
// une référence explicite comme celle-ci). Ne type que ce qui est réellement utilisé
// ici (génération du QR code d'appairage du scan smartphone, voir Show.svelte).
declare module 'qrcode' {
  function toDataURL (text: string): Promise<string>
  const QRCode: { toDataURL: typeof toDataURL }
  export default QRCode
}
