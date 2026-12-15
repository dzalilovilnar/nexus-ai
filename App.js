import React, { useEffect, useRef, useState } from 'react';
import { SafeAreaView, View, Text, TextInput, TouchableOpacity, FlatList, KeyboardAvoidingView, Platform, ActivityIndicator, StyleSheet, Alert, Switch } from 'react-native';
import * as Speech from 'expo-speech';
import * as SecureStore from 'expo-secure-store';
import { ExpoSpeechRecognitionModule, useSpeechRecognitionEvent } from 'expo-speech-recognition';

const PURPLE = '#9B6BFF';
const API_KEY = 'nexus-client-demo-change-me';

export default function App() {
  const [server, setServer] = useState('');
  const [token, setToken] = useState('');
  const [showSettings, setShowSettings] = useState(false);
  const [draft, setDraft] = useState('');
  const [busy, setBusy] = useState(false);
  const [listening, setListening] = useState(false);
  const [speak, setSpeak] = useState(true);
  const [messages, setMessages] = useState([{id:'welcome', role:'assistant', content:'Я NEXUS AI. Напиши сообщение или нажми на микрофон, чтобы поговорить.'}]);
  const listRef = useRef(null);

  useEffect(() => {
    (async () => {
      setServer((await SecureStore.getItemAsync('nexus_server')) || '');
      setToken((await SecureStore.getItemAsync('nexus_token')) || '');
    })();
  }, []);

  useSpeechRecognitionEvent('result', event => {
    const text = event.results?.[0]?.transcript;
    if (text) setDraft(text);
  });
  useSpeechRecognitionEvent('end', () => setListening(false));
  useSpeechRecognitionEvent('error', event => {
    setListening(false);
    Alert.alert('Голосовой ввод', event.message || 'Не удалось распознать речь.');
  });

  async function saveSettings() {
    await SecureStore.setItemAsync('nexus_server', server.trim());
    await SecureStore.setItemAsync('nexus_token', token.trim());
    setShowSettings(false);
    Alert.alert('Сохранено', 'Настройки подключения сохранены на этом iPhone.');
  }

  async function send(textOverride) {
    const text = (textOverride ?? draft).trim();
    if (!text || busy) return;
    if (!server.trim()) {
      setShowSettings(true);
      Alert.alert('Нужен сервер', 'Сначала укажи HTTPS-адрес сервера в настройках.');
      return;
    }
    const next = [...messages, {id:String(Date.now()), role:'user', content:text}];
    setMessages(next); setDraft(''); setBusy(true);
    try {
      const response = await fetch(server.replace(/\/$/,'') + '/v1/chat', {
        method:'POST',
        headers:{'Content-Type':'application/json','Authorization':'Bearer ' + (token || API_KEY)},
        body:JSON.stringify({messages:next.slice(-20).map(m=>({role:m.role,content:m.content}))})
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.detail || 'Ошибка сервера ' + response.status);
      const answer = data.answer || 'Сервер вернул пустой ответ.';
      setMessages(prev=>[...prev,{id:String(Date.now()+1),role:'assistant',content:answer}]);
      if (speak) Speech.speak(answer,{language:'ru-RU',pitch:0.88,rate:0.94});
    } catch (e) {
      setMessages(prev=>[...prev,{id:String(Date.now()+2),role:'assistant',content:'Не удалось связаться с сервером: '+e.message+'\\nПроверь адрес сервера и подключение.'}]);
    } finally { setBusy(false); }
  }

  async function startVoice() {
    try {
      const permission = await ExpoSpeechRecognitionModule.requestPermissionsAsync();
      if (!permission.granted) { Alert.alert('Микрофон', 'Разреши доступ к микрофону и распознаванию речи в настройках iPhone.'); return; }
      setListening(true);
      ExpoSpeechRecognitionModule.start({lang:'ru-RU', interimResults:true, continuous:false});
    } catch (e) { setListening(false); Alert.alert('Голосовой ввод', String(e)); }
  }

  function renderMessage({item}) {
    const mine = item.role === 'user';
    return <View style={[styles.bubble, mine ? styles.mine : styles.theirs]}>
      <Text style={styles.role}>{mine ? 'ТЫ' : 'NEXUS AI'}</Text>
      <Text style={styles.message}>{item.content}</Text>
      {!mine && <TouchableOpacity onPress={()=>Speech.speak(item.content,{language:'ru-RU',pitch:0.88,rate:0.94})}><Text style={styles.speak}>▶ Озвучить</Text></TouchableOpacity>}
    </View>;
  }

  return <SafeAreaView style={styles.safe}>
    <View style={styles.header}>
      <View><Text style={styles.brand}>NEXUS <Text style={{color:PURPLE}}>AI</Text></Text><Text style={styles.sub}>PERSONAL ASSISTANT</Text></View>
      <TouchableOpacity style={styles.gear} onPress={()=>setShowSettings(!showSettings)}><Text style={{fontSize:21}}>⚙️</Text></TouchableOpacity>
    </View>
    {showSettings && <View style={styles.settings}>
      <Text style={styles.section}>ПОДКЛЮЧЕНИЕ</Text>
      <TextInput value={server} onChangeText={setServer} placeholder="https://твой-сервер.example" placeholderTextColor="#777" autoCapitalize="none" style={styles.input}/>
      <TextInput value={token} onChangeText={setToken} placeholder="Клиентский токен" placeholderTextColor="#777" secureTextEntry style={styles.input}/>
      <View style={styles.switchRow}><Text style={styles.label}>Озвучивать ответы</Text><Switch value={speak} onValueChange={setSpeak} trackColor={{true:PURPLE}}/></View>
      <TouchableOpacity style={styles.save} onPress={saveSettings}><Text style={styles.saveText}>СОХРАНИТЬ</Text></TouchableOpacity>
    </View>}
    <KeyboardAvoidingView style={{flex:1}} behavior={Platform.OS==='ios'?'padding':undefined} keyboardVerticalOffset={8}>
      <FlatList ref={listRef} data={messages} keyExtractor={m=>m.id} renderItem={renderMessage} contentContainerStyle={styles.chat} onContentSizeChange={()=>listRef.current?.scrollToEnd({animated:true})}/>
      {busy && <View style={styles.loading}><ActivityIndicator color={PURPLE}/><Text style={styles.sub}> NEXUS думает...</Text></View>}
      <View style={styles.composer}>
        <TouchableOpacity style={[styles.mic,listening&&{backgroundColor:'#B23A58'}]} onPress={listening?()=>ExpoSpeechRecognitionModule.stop():startVoice}><Text style={{fontSize:22}}>🎙️</Text></TouchableOpacity>
        <TextInput style={styles.messageInput} value={draft} onChangeText={setDraft} placeholder="Напиши NEXUS..." placeholderTextColor="#777" multiline/>
        <TouchableOpacity style={styles.send} onPress={()=>send()}><Text style={{color:'#fff',fontSize:20}}>➤</Text></TouchableOpacity>
      </View>
      <Text style={styles.footer}>NEXUS AI • ответы требуют подключения к серверу</Text>
    </KeyboardAvoidingView>
  </SafeAreaView>;
}

const styles=StyleSheet.create({
 safe:{flex:1,backgroundColor:'#090811'},header:{paddingHorizontal:20,paddingVertical:16,flexDirection:'row',justifyContent:'space-between',alignItems:'center',borderBottomWidth:1,borderColor:'#211A32'},
 brand:{fontSize:25,fontWeight:'900',letterSpacing:2,color:'#F7F2FF'},sub:{fontSize:9,color:'#8B829A',letterSpacing:2,marginTop:3},gear:{backgroundColor:'#1B1428',padding:10,borderRadius:14},
 chat:{padding:16,paddingBottom:24},bubble:{maxWidth:'88%',padding:14,borderRadius:18,marginVertical:7},mine:{alignSelf:'flex-end',backgroundColor:'#39245B',borderBottomRightRadius:5},theirs:{alignSelf:'flex-start',backgroundColor:'#171421',borderWidth:1,borderColor:'#30263F',borderBottomLeftRadius:5},
 role:{fontSize:9,color:PURPLE,fontWeight:'800',letterSpacing:1,marginBottom:6},message:{fontSize:15,color:'#F3EFF8',lineHeight:22},speak:{color:'#B99AFF',fontSize:12,marginTop:10},composer:{flexDirection:'row',alignItems:'flex-end',padding:12,borderTopWidth:1,borderColor:'#211A32',gap:8},mic:{width:46,height:46,borderRadius:16,backgroundColor:'#251A39',alignItems:'center',justifyContent:'center'},messageInput:{flex:1,minHeight:46,maxHeight:110,backgroundColor:'#171421',borderRadius:16,color:'#fff',paddingHorizontal:14,paddingVertical:12,fontSize:15},send:{width:46,height:46,borderRadius:16,backgroundColor:PURPLE,alignItems:'center',justifyContent:'center'},footer:{textAlign:'center',fontSize:9,color:'#655D70',paddingBottom:8},settings:{padding:16,backgroundColor:'#15111F',borderBottomWidth:1,borderColor:'#342447'},section:{color:PURPLE,fontWeight:'800',fontSize:11,letterSpacing:1,marginBottom:10},input:{backgroundColor:'#090811',borderWidth:1,borderColor:'#382B4C',borderRadius:12,padding:12,color:'#fff',marginBottom:9},switchRow:{flexDirection:'row',justifyContent:'space-between',alignItems:'center',paddingVertical:8},label:{color:'#EDE7F5'},save:{backgroundColor:PURPLE,padding:13,borderRadius:12,alignItems:'center',marginTop:8},saveText:{color:'#fff',fontWeight:'900',letterSpacing:1},loading:{flexDirection:'row',alignItems:'center',paddingHorizontal:20,paddingBottom:6}
});
