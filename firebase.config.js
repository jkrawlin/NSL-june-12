// Import the functions you need from the SDKs you need
import { initializeApp } from "firebase/app";
import { getAnalytics } from "firebase/analytics";
import { getFirestore } from "firebase/firestore";
import { getStorage } from "firebase/storage";

// Your web app's Firebase configuration
// For Firebase JS SDK v7.20.0 and later, measurementId is optional
const firebaseConfig = {
  apiKey: "AIzaSyDLltkEc7Ctmihjiw9SNuNJvQ0Gnv1_c_U",
  authDomain: "nsltransportandservices.firebaseapp.com",
  projectId: "nsltransportandservices",
  storageBucket: "nsltransportandservices.firebasestorage.app",
  messagingSenderId: "434403286844",
  appId: "1:434403286844:web:33985a81da2ca813d2c839",
  measurementId: "G-3PPQQDEC1J"
};

// Initialize Firebase
const app = initializeApp(firebaseConfig);
const analytics = getAnalytics(app);
const db = getFirestore(app);
const storage = getStorage(app);

export { app, analytics, db, storage };
