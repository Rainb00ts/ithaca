/* Ithaca reminders: shows pushes sent by scripts/remind.mjs while the app is closed. */
importScripts("https://www.gstatic.com/firebasejs/10.12.2/firebase-app-compat.js");
importScripts("https://www.gstatic.com/firebasejs/10.12.2/firebase-messaging-compat.js");
firebase.initializeApp({apiKey:"AIzaSyCIcJtgDWK_jih97uJnU7OSZ-C8FzcXkK8",authDomain:"ithaca-e8236.firebaseapp.com",projectId:"ithaca-e8236",storageBucket:"ithaca-e8236.firebasestorage.app",messagingSenderId:"763104763727",appId:"1:763104763727:web:f9907cc1581d437456af3a"});
firebase.messaging();
