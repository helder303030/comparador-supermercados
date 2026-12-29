// Copiar para `firebase-config.js` e colar os valores de:
// Consola Firebase > Definições do projeto > Geral > As suas apps > Web.
//
// Estes valores identificam o projeto e não são uma palavra-passe: podem ficar
// no site público. Quem protege os dados são as regras do Firestore + login Google.
//
// NUNCA colar aqui a chave da Service Account (ficheiro .json com "private_key").
// Essa fica só no PC, fora do Git, e é usada apenas pelo servidor MCP.
export const firebaseConfig = {
  apiKey: "COLAR_AQUI",
  authDomain: "O-TEU-PROJETO.firebaseapp.com",
  projectId: "O-TEU-PROJETO",
  storageBucket: "O-TEU-PROJETO.firebasestorage.app",
  messagingSenderId: "COLAR_AQUI",
  appId: "COLAR_AQUI",
};
