import React, { useState, useEffect, useRef } from 'react';
import { User, Message, Server, DMChannel, UserStatus } from './types';
import { Auth } from './components/Auth';
import { VideoCall } from './components/VideoCall';
import { generateGeminiResponse } from './services/geminiService';
import { 
  Volume2, Mic, Headphones, 
  Plus, Phone, Video, 
  Pin, Users, Search, Hash as HashIcon,
  LogOut, Smile, Gift, Sticker,
  PhoneIncoming, X, Check, UserPlus, MessageSquare
} from 'lucide-react';

// --- Constants & Mock Data ---

const MOCK_SERVERS: Server[] = [
  {
    id: 's1',
    name: 'Нейросети и ИИ',
    icon: 'https://picsum.photos/seed/mid/200',
    channels: [
      { id: 'c1', name: 'основной', type: 'text' },
      { id: 'c2', name: 'генерации', type: 'text' },
      { id: 'c3', name: 'голосовой', type: 'voice' }
    ]
  },
  {
    id: 's2',
    name: 'Клуб Разработчиков',
    icon: 'https://picsum.photos/seed/rust/200',
    channels: [
      { id: 'c4', name: 'помощь-с-кодом', type: 'text' },
      { id: 'c5', name: 'оффтоп', type: 'text' }
    ]
  }
];

// Default bots/static users
const STATIC_USERS: User[] = [
  { id: 'u2', username: 'Клайд (ИИ)', discriminator: '0000', avatar: 'https://cdn.discordapp.com/embed/avatars/0.png', status: UserStatus.ONLINE, isBot: true },
];

const DEFAULT_DMS: DMChannel[] = [
  { id: 'dm1', type: 'dm', recipients: ['u2'], lastMessage: 'Привет! Я твой ИИ-помощник.', unreadCount: 1 },
];

// Declare PeerJS
declare global {
  interface Window {
    Peer: any;
  }
}

// --- Main Component ---

export default function App() {
  const [user, setUser] = useState<User | null>(null);
  const [allUsers, setAllUsers] = useState<User[]>(STATIC_USERS);
  const [dms, setDms] = useState<DMChannel[]>(DEFAULT_DMS);
  const [activeServerId, setActiveServerId] = useState<string | null>(null); // null = Home/DM
  const [activeChannelId, setActiveChannelId] = useState<string>('dm1');
  const [messages, setMessages] = useState<Record<string, Message[]>>({});
  const [inputVal, setInputVal] = useState('');
  
  // PeerJS State
  const peerInstance = useRef<any>(null);
  const [incomingCall, setIncomingCall] = useState<any>(null); // The call object
  const [isInCall, setIsInCall] = useState(false);
  const [callPartner, setCallPartner] = useState<User | null>(null);
  const [isVoiceCall, setIsVoiceCall] = useState(false);

  // UI State
  const [showAddFriend, setShowAddFriend] = useState(false);
  const [showCreateGroup, setShowCreateGroup] = useState(false);
  const [friendInput, setFriendInput] = useState('');
  const [selectedFriends, setSelectedFriends] = useState<string[]>([]);
  
  const messagesEndRef = useRef<HTMLDivElement>(null);

  const getPeerId = (username: string) => `discordia-v1-${username.replace(/[^a-zA-Z0-9]/g, '')}`;

  // 1. Initialize Session
  useEffect(() => {
    const session = localStorage.getItem('discord_session');
    if (session) {
      const userData = JSON.parse(session);
      setUser(userData);
      initPeer(userData.username);
    }
    
    // Load AI Chat history
    setMessages(prev => ({
      ...prev,
      'dm1': [
        { id: 'm1', content: 'Привет! Я Клайд, твой ИИ-помощник на базе Gemini. Спроси меня о чем угодно!', authorId: 'u2', timestamp: Date.now() - 100000 }
      ]
    }));
  }, []);

  // 2. Initialize PeerJS
  const initPeer = (username: string) => {
    if (peerInstance.current) return;

    const id = getPeerId(username);
    const peer = new window.Peer(id, { debug: 2 });

    peer.on('open', (id: string) => {
      console.log('Мой Peer ID:', id);
    });

    peer.on('call', (call: any) => {
      console.log('Входящий звонок от', call.peer);
      const callerName = call.peer.replace('discordia-v1-', '');
      
      const callerUser: User = {
        id: call.peer,
        username: callerName,
        discriminator: '????',
        avatar: `https://ui-avatars.com/api/?name=${callerName}&background=random`,
        status: UserStatus.ONLINE
      };

      setCallPartner(callerUser);
      setIncomingCall(call);
      // Default to video for incoming, logic in VideoCall handles streams
      setIsVoiceCall(false); 
    });

    peer.on('connection', (conn: any) => {
      conn.on('data', (data: any) => {
        if (data.type === 'chat') {
           // Handle incoming chat
           const senderName = data.author;
           const content = data.content;
           const groupId = data.groupId; // Optional group ID if it's a group chat

           // Logic to route message
           let targetChannelId = '';
           
           if (groupId) {
              // It's a group message
              // Check if we have this group
              const exists = dms.find(d => d.id === groupId);
              if (!exists) {
                 // We were added to a group blindly
                 const newGroup: DMChannel = {
                    id: groupId,
                    type: 'group',
                    recipients: data.recipients || [], // The sender should send the user list
                    name: data.groupName || 'Групповой чат',
                    unreadCount: 1
                 };
                 setDms(prev => [...prev, newGroup]);
                 targetChannelId = groupId;
              } else {
                 targetChannelId = groupId;
              }
           } else {
               // Direct 1:1
               const existingDm = dms.find(d => d.recipients.length === 1 && d.recipients[0] === `real_user_${senderName}`);
               if (existingDm) {
                   targetChannelId = existingDm.id;
               } else {
                   // Create new DM
                   const senderId = `real_user_${senderName}`;
                   targetChannelId = `dm_${senderName}`;
                   
                   // Ensure user exists in our list
                   const senderUser = {
                      id: senderId,
                      username: senderName,
                      discriminator: '0000',
                      avatar: `https://ui-avatars.com/api/?name=${senderName}&background=random`,
                      status: UserStatus.ONLINE
                   } as User;
                   
                   setAllUsers(prev => {
                      if(prev.find(u => u.id === senderId)) return prev;
                      return [...prev, senderUser];
                   });

                   setDms(prev => [...prev, {
                      id: targetChannelId,
                      type: 'dm',
                      recipients: [senderId],
                      unreadCount: 1
                   }]);
               }
           }

           const incomingMsg: Message = {
              id: Date.now().toString() + Math.random(),
              content: content,
              authorId: `real_user_${senderName}`,
              timestamp: Date.now()
           };
           
           setMessages(prev => ({
              ...prev,
              [targetChannelId]: [...(prev[targetChannelId] || []), incomingMsg]
           }));
        }
      });
    });

    peerInstance.current = peer;
  };

  // 3. Load Friends
  useEffect(() => {
    const storedFriends = localStorage.getItem(`discord_friends_${user?.username}`);
    if (storedFriends) {
      const friendsList: User[] = JSON.parse(storedFriends);
      setAllUsers([...STATIC_USERS, ...friendsList]);
      
      // Reconstruct 1:1 DMs
      const friendDMs = friendsList.map(f => ({
        id: `dm_${f.username}`,
        type: 'dm' as const,
        recipients: [f.id],
        unreadCount: 0
      }));
      setDms(prev => [...DEFAULT_DMS, ...friendDMs]);
    }
  }, [user]);

  useEffect(() => {
    if (messagesEndRef.current) {
      messagesEndRef.current.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages, activeChannelId]);

  const handleLogin = (username: string) => {
    const newUser: User = {
      id: `real_user_${username}`,
      username,
      discriminator: Math.floor(1000 + Math.random() * 9000).toString(),
      avatar: `https://ui-avatars.com/api/?name=${username}&background=random`,
      status: UserStatus.ONLINE
    };
    setUser(newUser);
    localStorage.setItem('discord_session', JSON.stringify(newUser));
    initPeer(username);
  };

  const handleLogout = () => {
    localStorage.removeItem('discord_session');
    if (peerInstance.current) {
      peerInstance.current.destroy();
      peerInstance.current = null;
    }
    setUser(null);
    setIsInCall(false);
  };

  const addFriend = () => {
    if (!friendInput.trim() || !user) return;
    const name = friendInput.trim();
    
    const newFriend: User = {
      id: `real_user_${name}`,
      username: name,
      discriminator: '0000',
      avatar: `https://ui-avatars.com/api/?name=${name}&background=random`,
      status: UserStatus.ONLINE
    };

    const currentFriendsStr = localStorage.getItem(`discord_friends_${user.username}`);
    const currentFriends: User[] = currentFriendsStr ? JSON.parse(currentFriendsStr) : [];
    
    if (!currentFriends.find(f => f.username === name)) {
       const updatedFriends = [...currentFriends, newFriend];
       localStorage.setItem(`discord_friends_${user.username}`, JSON.stringify(updatedFriends));
       
       setAllUsers(prev => [...prev, newFriend]);
       setDms(prev => [...prev, {
          id: `dm_${name}`,
          type: 'dm',
          recipients: [newFriend.id],
          unreadCount: 0
       }]);
    }
    
    setFriendInput('');
    setShowAddFriend(false);
  };

  const createGroup = () => {
    if (selectedFriends.length === 0) return;
    
    // Generate a group ID
    const groupId = `group_${Date.now()}`;
    // Default name
    const names = selectedFriends.map(id => allUsers.find(u => u.id === id)?.username).join(', ');
    const groupName = names.length > 30 ? names.substring(0, 30) + '...' : names;

    const newGroup: DMChannel = {
       id: groupId,
       type: 'group',
       recipients: selectedFriends,
       name: groupName,
       unreadCount: 0
    };

    setDms(prev => [newGroup, ...prev]);
    setActiveChannelId(groupId);
    setShowCreateGroup(false);
    setSelectedFriends([]);
  };

  const sendMessage = async () => {
    if (!inputVal.trim() || !user) return;

    const newMessage: Message = {
      id: Date.now().toString(),
      content: inputVal,
      authorId: user.id,
      timestamp: Date.now()
    };

    const channelId = activeChannelId;
    const channel = dms.find(d => d.id === channelId);
    
    setMessages(prev => ({
      ...prev,
      [channelId]: [...(prev[channelId] || []), newMessage]
    }));
    setInputVal('');

    // P2P Send Logic
    if (channel && peerInstance.current) {
       // Send to ALL recipients in the channel
       channel.recipients.forEach(rId => {
          const recipientUser = allUsers.find(u => u.id === rId);
          if (recipientUser && !recipientUser.isBot) {
             const conn = peerInstance.current.connect(getPeerId(recipientUser.username));
             conn.on('open', () => {
                conn.send({ 
                   type: 'chat', 
                   content: inputVal, 
                   author: user.username,
                   groupId: channel.type === 'group' ? channel.id : undefined,
                   recipients: channel.recipients, // Send member list so they can construct group
                   groupName: channel.name
                });
             });
          }
       });
    }

    // Handle AI Response
    if (activeChannelId === 'dm1') {
      setTimeout(async () => {
        const aiResponse = await generateGeminiResponse(newMessage.content);
        const botMsg: Message = {
          id: (Date.now() + 1).toString(),
          content: aiResponse,
          authorId: 'u2',
          timestamp: Date.now()
        };
        setMessages(prev => ({
          ...prev,
          [channelId]: [...(prev[channelId] || []), botMsg]
        }));
      }, 600);
    }
  };

  const startCall = (partnerId: string, voiceOnly: boolean = false) => {
    const partner = allUsers.find(u => u.id === partnerId);
    if (partner) {
      if (partner.isBot) {
        alert("Вы пока не можете звонить ИИ-ботам!");
        return;
      }
      setCallPartner(partner);
      setIncomingCall(null); 
      setIsInCall(true);
      setIsVoiceCall(voiceOnly);
    }
  };

  const answerCall = () => {
    setIsInCall(true);
  };

  const rejectCall = () => {
    if (incomingCall) incomingCall.close();
    setIncomingCall(null);
    setCallPartner(null);
  };

  const getActiveChannelInfo = () => {
    if (!activeServerId) {
      const dm = dms.find(d => d.id === activeChannelId);
      if (dm) {
         if (dm.type === 'group') {
            return { name: dm.name || 'Групповой чат', icon: <Users size={24} />, recipients: dm.recipients };
         }
         // Single DM
         const u = allUsers.find(u => u.id === dm.recipients[0]);
         return { name: u?.username || 'Неизвестный', icon: <img src={u?.avatar} className="w-6 h-6 rounded-full" />, recipients: dm.recipients };
      }
      return { name: 'Друзья', icon: <Users size={24} />, recipients: [] };
    } else {
      const server = MOCK_SERVERS.find(s => s.id === activeServerId);
      const channel = server?.channels.find(c => c.id === activeChannelId);
      return { name: channel?.name || 'неизвестный', icon: <HashIcon size={20} />, recipients: [] };
    }
  };

  const activeInfo = getActiveChannelInfo();

  if (!user) {
    return <Auth onLogin={handleLogin} />;
  }

  if (isInCall && callPartner) {
    return (
      <VideoCall 
        currentUser={user} 
        partner={callPartner} 
        onEndCall={() => {
          setIsInCall(false);
          setIncomingCall(null);
          setCallPartner(null);
        }} 
        incomingCall={incomingCall}
        peer={peerInstance.current}
        isVoiceOnly={isVoiceCall}
      />
    );
  }

  const currentMessages = messages[activeChannelId] || [];
  const activeServer = MOCK_SERVERS.find(s => s.id === activeServerId);
  const isDM = !activeServerId;

  return (
    <div className="flex w-full h-full bg-discord-dark overflow-hidden font-sans relative">
      
      {/* Incoming Call Modal */}
      {incomingCall && !isInCall && (
        <div className="absolute inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm">
          <div className="bg-discord-light p-6 rounded-lg shadow-2xl flex flex-col items-center animate-bounce-small border border-discord-blurple">
             <img src={callPartner?.avatar} className="w-24 h-24 rounded-full mb-4 border-4 border-discord-blurple" />
             <h2 className="text-xl font-bold text-white mb-1">{callPartner?.username}</h2>
             <p className="text-gray-400 mb-6">Входящий звонок...</p>
             <div className="flex space-x-8">
                <button onClick={rejectCall} className="flex flex-col items-center group">
                   <div className="w-14 h-14 bg-discord-red rounded-full flex items-center justify-center text-white mb-2 group-hover:opacity-80 transition-all">
                      <X size={24} />
                   </div>
                   <span className="text-xs text-gray-400">Отклонить</span>
                </button>
                <button onClick={answerCall} className="flex flex-col items-center group">
                   <div className="w-14 h-14 bg-discord-green rounded-full flex items-center justify-center text-white mb-2 group-hover:opacity-80 transition-all animate-pulse">
                      <PhoneIncoming size={24} />
                   </div>
                   <span className="text-xs text-gray-400">Принять</span>
                </button>
             </div>
          </div>
        </div>
      )}

      {/* Add Friend Modal */}
      {showAddFriend && (
        <div className="absolute inset-0 z-40 flex items-center justify-center bg-black/50">
           <div className="bg-discord-light p-6 rounded-lg w-96 shadow-xl border border-discord-divider">
              <h3 className="text-white font-bold text-lg mb-2">Добавить друга</h3>
              <p className="text-gray-400 text-sm mb-4">Введите имя пользователя точно так же, как при регистрации.</p>
              <input 
                 autoFocus
                 className="w-full bg-discord-dark p-2 rounded text-white focus:outline-none focus:ring-2 focus:ring-discord-blurple mb-4"
                 placeholder="Имя пользователя (например, Алексей)"
                 value={friendInput}
                 onChange={e => setFriendInput(e.target.value)}
                 onKeyDown={e => e.key === 'Enter' && addFriend()}
              />
              <div className="flex justify-end space-x-2">
                 <button onClick={() => setShowAddFriend(false)} className="text-gray-300 hover:underline px-3 py-1">Отмена</button>
                 <button onClick={addFriend} className="bg-discord-blurple text-white px-4 py-1.5 rounded hover:bg-indigo-500">Добавить</button>
              </div>
           </div>
        </div>
      )}

      {/* Create Group Modal */}
      {showCreateGroup && (
         <div className="absolute inset-0 z-40 flex items-center justify-center bg-black/50">
            <div className="bg-discord-light p-6 rounded-lg w-96 shadow-xl border border-discord-divider flex flex-col max-h-[500px]">
               <h3 className="text-white font-bold text-lg mb-2">Создать групповой чат</h3>
               <p className="text-gray-400 text-sm mb-4">Выберите друзей для добавления в группу.</p>
               
               <div className="flex-1 overflow-y-auto mb-4 space-y-2 pr-2">
                  {allUsers.filter(u => !u.isBot && u.id !== user.id).map(u => (
                     <div 
                        key={u.id} 
                        onClick={() => {
                           if (selectedFriends.includes(u.id)) {
                              setSelectedFriends(prev => prev.filter(id => id !== u.id));
                           } else {
                              setSelectedFriends(prev => [...prev, u.id]);
                           }
                        }}
                        className={`flex items-center p-2 rounded cursor-pointer border ${selectedFriends.includes(u.id) ? 'border-discord-green bg-discord-dark/50' : 'border-transparent hover:bg-discord-dark'}`}
                     >
                        <div className={`w-4 h-4 rounded border mr-3 flex items-center justify-center ${selectedFriends.includes(u.id) ? 'bg-discord-green border-discord-green' : 'border-gray-500'}`}>
                           {selectedFriends.includes(u.id) && <Check size={12} className="text-white" />}
                        </div>
                        <img src={u.avatar} className="w-8 h-8 rounded-full mr-2" />
                        <span className="text-white">{u.username}</span>
                     </div>
                  ))}
                  {allUsers.filter(u => !u.isBot && u.id !== user.id).length === 0 && (
                     <p className="text-gray-500 text-center py-4">Друзья пока не добавлены.</p>
                  )}
               </div>

               <div className="flex justify-end space-x-2">
                  <button onClick={() => setShowCreateGroup(false)} className="text-gray-300 hover:underline px-3 py-1">Отмена</button>
                  <button 
                     onClick={createGroup} 
                     disabled={selectedFriends.length === 0}
                     className={`bg-discord-blurple text-white px-4 py-1.5 rounded ${selectedFriends.length === 0 ? 'opacity-50 cursor-not-allowed' : 'hover:bg-indigo-500'}`}
                  >
                     Создать группу
                  </button>
               </div>
            </div>
         </div>
      )}

      {/* 1. Server List */}
      <nav className="w-[72px] bg-discord-dark flex flex-col items-center py-3 space-y-2 overflow-y-auto no-scrollbar z-20">
        <div 
          onClick={() => setActiveServerId(null)}
          className={`w-12 h-12 rounded-[24px] flex items-center justify-center bg-discord-light hover:bg-discord-blurple hover:rounded-[16px] transition-all cursor-pointer group ${!activeServerId ? 'bg-discord-blurple rounded-[16px]' : ''}`}
          title="Личные сообщения"
        >
          <img src="https://assets-global.website-files.com/6257adef93867e56f84d3092/636e0a6a49cf127bf92de1e2_icon_clyde_blurple_RGB.png" className={`w-7 h-7 transition-all ${!activeServerId ? 'brightness-200 grayscale-0' : 'grayscale brightness-150 group-hover:grayscale-0'}`} alt="Главная" />
        </div>

        <div className="w-8 h-[2px] bg-discord-light rounded-full"></div>

        {MOCK_SERVERS.map(server => (
          <div key={server.id} className="relative group w-full flex justify-center">
            {activeServerId === server.id && (
              <div className="absolute left-0 top-2 bottom-2 w-1 bg-white rounded-r-full"></div>
            )}
             {activeServerId !== server.id && (
              <div className="absolute left-0 top-5 bottom-5 w-1 bg-white rounded-r-full opacity-0 group-hover:opacity-100 transition-all"></div>
            )}

            <div 
              onClick={() => {
                setActiveServerId(server.id);
                setActiveChannelId(server.channels[0].id);
              }}
              className={`w-12 h-12 rounded-[24px] overflow-hidden cursor-pointer transition-all duration-200 group-hover:rounded-[16px] flex items-center justify-center bg-discord-light text-white text-[10px] font-bold ${activeServerId === server.id ? 'rounded-[16px] ring-2 ring-discord-blurple ring-offset-2 ring-offset-discord-dark' : ''}`}
              title={server.name}
            >
              {/* Fallback if image fails, but using nice images */}
              <img src={server.icon} alt={server.name} className="w-full h-full object-cover" />
            </div>
          </div>
        ))}

        <button className="w-12 h-12 rounded-[24px] flex items-center justify-center bg-discord-light hover:bg-discord-green hover:rounded-[16px] text-discord-green hover:text-white transition-all cursor-pointer" title="Добавить сервер">
          <Plus size={24} />
        </button>
      </nav>

      {/* 2. Sidebar (Channels or DMs) */}
      <div className="w-60 bg-discord-light flex flex-col min-w-[240px]">
        <div className="h-12 px-4 flex items-center justify-between shadow-sm border-b border-discord-dark hover:bg-discord-highlight cursor-pointer transition-colors">
          <h1 className="font-bold text-white truncate">{activeServer ? activeServer.name : 'Личные сообщения'}</h1>
          {isDM && (
             <button 
                onClick={() => setShowCreateGroup(true)} 
                className="text-gray-400 hover:text-white"
                title="Создать группу"
             >
                <Plus size={16} />
             </button>
          )}
        </div>

        <div className="flex-1 overflow-y-auto p-2 space-y-0.5 scrollbar-hide">
          {!activeServer ? (
            <>
              <div className="px-2 py-2 mb-2">
                 <button 
                   onClick={() => setShowAddFriend(true)}
                   className="w-full text-left px-2 py-1 text-gray-400 rounded bg-discord-dark/50 text-xs font-bold hover:bg-discord-dark hover:text-white transition-colors"
                 >
                   Найти или начать беседу
                 </button>
              </div>
              <div className="mt-4 px-2 flex justify-between items-center text-xs font-bold text-gray-400 uppercase hover:text-gray-300 cursor-pointer group">
                <span>Личные сообщения</span>
                <button 
                  className="hover:text-white focus:outline-none" 
                  onClick={(e) => {
                     e.stopPropagation();
                     setShowAddFriend(true);
                  }} 
                  title="Добавить друга"
                >
                   <Plus size={14} />
                </button>
              </div>
              <div className="mt-2 space-y-1">
                {dms.map(dm => {
                  let displayInfo;
                  if (dm.type === 'group') {
                      displayInfo = { name: dm.name || 'Группа', icon: null, status: null, isBot: false };
                  } else {
                      const r = allUsers.find(u => u.id === dm.recipients[0]);
                      displayInfo = { name: r?.username || 'Пользователь', icon: r?.avatar, status: r?.status, isBot: r?.isBot };
                  }

                  return (
                    <div 
                      key={dm.id}
                      onClick={() => setActiveChannelId(dm.id)}
                      className={`flex items-center px-2 py-2 rounded cursor-pointer group ${activeChannelId === dm.id ? 'bg-discord-highlight text-white' : 'text-gray-400 hover:bg-discord-highlight/50 hover:text-gray-200'}`}
                    >
                      <div className="relative mr-3">
                        {dm.type === 'group' ? (
                            <div className="w-8 h-8 rounded-full bg-discord-highlight flex items-center justify-center text-white">
                               <Users size={16} />
                            </div>
                        ) : (
                           <>
                            <img src={displayInfo.icon || ''} className="w-8 h-8 rounded-full" alt={displayInfo.name} />
                            <div className={`absolute bottom-0 right-0 w-3 h-3 border-2 border-discord-light rounded-full ${displayInfo.status === 'online' ? 'bg-discord-green' : 'bg-gray-500'}`}></div>
                           </>
                        )}
                      </div>
                      <div className="flex-1 overflow-hidden">
                         <div className="flex justify-between items-center">
                            <span className="font-medium truncate">{displayInfo.name}</span>
                            {displayInfo.isBot && <span className="bg-discord-blurple text-[10px] px-1 rounded text-white ml-1">БОТ</span>}
                         </div>
                         <div className="text-xs truncate text-gray-500">
                            {dm.type === 'group' ? `${dm.recipients.length} участников` : 'Личное сообщение'}
                         </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </>
          ) : (
            activeServer.channels.map(channel => (
              <div 
                key={channel.id}
                onClick={() => setActiveChannelId(channel.id)}
                className={`flex items-center px-2 py-1.5 rounded cursor-pointer group ${activeChannelId === channel.id ? 'bg-discord-highlight text-white' : 'text-gray-400 hover:bg-discord-highlight/50 hover:text-gray-200'}`}
              >
                 {channel.type === 'text' ? <HashIcon size={18} className="mr-1.5 text-gray-500" /> : <Volume2 size={18} className="mr-1.5 text-gray-500" />}
                 <span className={`font-medium truncate ${activeChannelId === channel.id ? 'text-white' : ''}`}>{channel.name}</span>
              </div>
            ))
          )}
        </div>

        <div className="bg-discord-dark/90 p-2 flex items-center justify-between border-t border-discord-dark">
          <div className="flex items-center hover:bg-discord-highlight/50 p-1 rounded cursor-pointer transition-colors group min-w-0 mr-1" title="Настройки пользователя">
            <div className="relative">
              <img src={user.avatar} className="w-8 h-8 rounded-full" alt="Me" />
              <div className="absolute bottom-0 right-0 w-2.5 h-2.5 border-2 border-discord-dark bg-discord-green rounded-full"></div>
            </div>
            <div className="ml-2 overflow-hidden">
              <div className="text-xs font-bold text-white truncate">{user.username}</div>
              <div className="text-[10px] text-gray-400 truncate">#{user.discriminator}</div>
            </div>
          </div>
          <div className="flex items-center">
            <button className="p-1.5 hover:bg-discord-highlight rounded" title="Выключить микрофон"><Mic size={18} /></button>
            <button className="p-1.5 hover:bg-discord-highlight rounded" title="Выключить звук"><Headphones size={18} /></button>
            <button onClick={handleLogout} className="p-1.5 hover:bg-discord-highlight rounded" title="Выйти"><LogOut size={18} /></button>
          </div>
        </div>
      </div>

      {/* 3. Main Chat Area */}
      <div className="flex-1 bg-discord-lighter flex flex-col min-w-0">
        
        <div className="h-12 border-b border-discord-divider flex items-center px-4 shadow-sm justify-between bg-discord-lighter">
           <div className="flex items-center overflow-hidden">
              {isDM ? (
                 <div className="flex items-center text-white font-bold">
                    <span className="text-gray-400 mr-2">@</span>
                    <span>{activeInfo.name}</span>
                 </div>
              ) : (
                 <div className="flex items-center text-white font-bold">
                    <HashIcon size={20} className="text-gray-400 mr-2" />
                    <span>{activeInfo.name}</span>
                 </div>
              )}
           </div>
           
           <div className="flex items-center space-x-4 text-gray-400">
              {isDM && activeInfo.recipients.length > 0 && (
                <>
                 <button 
                     className="hover:text-white" 
                     onClick={() => {
                         if(activeInfo.recipients.length > 0) startCall(activeInfo.recipients[0], true);
                     }}
                     title="Начать голосовой звонок"
                 >
                     <Phone size={24} />
                 </button>
                 <button 
                    className="hover:text-white text-discord-text" 
                    onClick={() => {
                       if(activeInfo.recipients.length > 0) startCall(activeInfo.recipients[0], false);
                    }}
                    title="Начать видеозвонок"
                 >
                     <Video size={24} />
                 </button>
                </>
              )}
              <div className="cursor-pointer hover:text-white hidden md:block" title="Закрепленные сообщения">
                <Pin size={24} />
              </div>
              <div className="bg-discord-dark px-2 py-1 rounded text-xs flex items-center w-32 md:w-48">
                 <input type="text" placeholder="Поиск" className="bg-transparent border-none text-white focus:outline-none w-full" />
                 <Search size={14} />
              </div>
           </div>
        </div>

        <div className="flex-1 overflow-y-auto p-4 space-y-4 scrollbar-thin scrollbar-thumb-discord-dark scrollbar-track-transparent">
          {currentMessages.length === 0 && (
            <div className="flex flex-col justify-end h-full pb-10">
               <div className="w-16 h-16 bg-discord-highlight rounded-full flex items-center justify-center mb-4">
                  {isDM ? (activeInfo.icon || <Users size={40} className="text-white"/>) : <HashIcon size={40} className="text-white" />}
               </div>
               <h1 className="text-3xl font-bold text-white mb-2">Добро пожаловать в {isDM ? '@' : '#'}{activeInfo.name}!</h1>
               <p className="text-gray-400">
                 {isDM && activeServerId === null
                   ? "Здесь начинается история ваших личных сообщений."
                   : "Это начало канала. Чувствуйте себя как дома."}
               </p>
            </div>
          )}
          
          {currentMessages.map((msg, idx) => {
             const prevMsg = currentMessages[idx - 1];
             const isSameAuthor = prevMsg && prevMsg.authorId === msg.authorId && (msg.timestamp - prevMsg.timestamp < 300000);
             const author = msg.authorId === user.id ? user : allUsers.find(u => u.id === msg.authorId);

             return (
               <div key={msg.id} className={`group flex pr-4 ${isSameAuthor ? 'mt-0.5 hover:bg-black/5 py-0.5' : 'mt-4 hover:bg-black/5 py-0.5'}`}>
                  {!isSameAuthor ? (
                    <div className="w-12 flex justify-center pt-1 cursor-pointer">
                        <img src={author?.avatar || 'https://cdn.discordapp.com/embed/avatars/0.png'} alt="Avatar" className="w-10 h-10 rounded-full hover:opacity-80 transition-opacity" />
                    </div>
                  ) : (
                    <div className="w-12 text-[10px] text-gray-500 hidden group-hover:flex justify-center items-center select-none">
                        {new Date(msg.timestamp).toLocaleTimeString([], {hour: '2-digit', minute:'2-digit'})}
                    </div>
                  )}
                  
                  <div className="flex-1 min-w-0 pl-2">
                     {!isSameAuthor && (
                       <div className="flex items-center mb-1">
                          <span className={`font-medium hover:underline cursor-pointer mr-2 ${author?.username === 'Клайд (ИИ)' ? 'text-discord-blurple' : 'text-white'}`}>
                            {author?.username || 'Неизвестный пользователь'}
                          </span>
                          {author?.isBot && <span className="bg-discord-blurple text-[10px] px-1 rounded text-white mr-2">БОТ</span>}
                          <span className="text-xs text-gray-400 ml-1">
                            {new Date(msg.timestamp).toLocaleDateString()} {new Date(msg.timestamp).toLocaleTimeString()}
                          </span>
                       </div>
                     )}
                     <p className={`text-discord-text whitespace-pre-wrap break-words ${isSameAuthor ? '' : ''}`}>{msg.content}</p>
                  </div>
               </div>
             );
          })}
          <div ref={messagesEndRef} />
        </div>

        {/* Input Area */}
        <div className="px-4 pb-6 bg-discord-lighter">
           <div className="bg-discord-light rounded-lg p-2 flex items-center shadow-sm">
              <button className="bg-gray-400 rounded-full p-1 text-discord-dark hover:text-white transition-colors mr-3">
                 <Plus size={16} className="font-bold" />
              </button>
              <input 
                type="text" 
                value={inputVal}
                onChange={(e) => setInputVal(e.target.value)}
                onKeyDown={(e) => {
                   if (e.key === 'Enter' && !e.shiftKey) {
                      e.preventDefault();
                      sendMessage();
                   }
                }}
                placeholder={`Написать ${isDM ? '@' + activeInfo.name : '#' + activeInfo.name}`}
                className="bg-transparent border-none flex-1 text-white focus:outline-none max-h-32 overflow-y-auto"
              />
              <div className="flex items-center space-x-3 text-gray-400 mx-2">
                 <div className="cursor-pointer hover:text-white" title="Подарок">
                    <Gift size={24} />
                 </div>
                 <div className="cursor-pointer hover:text-white" title="Стикеры">
                    <Sticker size={24} />
                 </div>
                 <div className="cursor-pointer hover:text-white" title="Эмодзи">
                    <Smile size={24} />
                 </div>
              </div>
           </div>
        </div>
      </div>
    </div>
  );
}