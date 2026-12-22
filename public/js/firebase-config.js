// Firebase 콘솔 > 프로젝트 설정 > 내 앱(웹)에서 확인하는 값.
// 이 값은 비밀번호가 아니라 앱 주소록이다. 데이터 보호는 firestore.rules가 맡는다.
// 다른 프로젝트에 올릴 때는 `firebase apps:sdkconfig web` 결과로 바꾼다.
// apiKey가 'YOUR_'로 시작하면 체험 모드로 열린다.
export const firebaseConfig = {
  apiKey: 'AIzaSyBzj0zmOsLiOsy-mNOR7GYEiZOspvVDg4I',
  authDomain: 'school-lunch-sign.firebaseapp.com',
  projectId: 'school-lunch-sign',
  storageBucket: 'school-lunch-sign.firebasestorage.app',
  messagingSenderId: '330170076794',
  appId: '1:330170076794:web:94fa3387f27de55004f5c3',
};
