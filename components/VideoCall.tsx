import React, { useEffect, useRef, useState } from 'react';
import { User } from '../types';
import { Mic, MicOff, Video, VideoOff, PhoneOff, Signal, Monitor, User as UserIcon } from 'lucide-react';

interface VideoCallProps {
  currentUser: User;
  partner: User;
  onEndCall: () => void;
  incomingCall?: any; // PeerJS MediaConnection
  peer: any; // The global peer instance
  isVoiceOnly?: boolean;
}

export const VideoCall: React.FC<VideoCallProps> = ({ currentUser, partner, onEndCall, incomingCall, peer, isVoiceOnly = false }) => {
  const localVideoRef = useRef<HTMLVideoElement>(null);
  const remoteVideoRef = useRef<HTMLVideoElement>(null);
  
  const [isMicOn, setIsMicOn] = useState(true);
  const [isCameraOn, setIsCameraOn] = useState(!isVoiceOnly);
  const [status, setStatus] = useState('Инициализация...');
  const [duration, setDuration] = useState(0);
  const [remoteStreamActive, setRemoteStreamActive] = useState(false);
  
  const localStreamRef = useRef<MediaStream | null>(null);
  const activeCallRef = useRef<any>(null);

  // Helper to sanitize usernames for PeerJS IDs
  const getPeerId = (username: string) => `discordia-v1-${username.replace(/[^a-zA-Z0-9]/g, '')}`;

  useEffect(() => {
    const start = async () => {
      try {
        // 1. Get Local Media
        const constraints = {
           video: !isVoiceOnly,
           audio: true
        };
        
        let stream: MediaStream;
        try {
          stream = await navigator.mediaDevices.getUserMedia(constraints);
        } catch (e) {
          console.warn("Не удалось получить запрошенные права, переключаемся на аудио", e);
          stream = await navigator.mediaDevices.getUserMedia({ audio: true, video: false });
          setIsCameraOn(false);
        }

        localStreamRef.current = stream;
        
        if (localVideoRef.current) {
          localVideoRef.current.srcObject = stream;
        }

        // 2. Handle Call Logic
        if (incomingCall) {
          // Case A: We are answering a call
          setStatus('Подключено');
          activeCallRef.current = incomingCall;
          
          incomingCall.answer(stream);
          
          incomingCall.on('stream', (remoteStream: MediaStream) => {
            setRemoteStreamActive(true);
            if (remoteVideoRef.current) {
              remoteVideoRef.current.srcObject = remoteStream;
            }
          });
          
          incomingCall.on('close', () => {
            onEndCall();
          });

        } else {
          // Case B: We are starting a call
          setStatus(isVoiceOnly ? `Звонок ${partner.username}...` : `Видеозвонок ${partner.username}...`);
          const partnerId = getPeerId(partner.username);
          
          if (!peer) {
            setStatus("Ошибка сети: P2P не готов");
            return;
          }

          const call = peer.call(partnerId, stream);
          activeCallRef.current = call;

          call.on('stream', (remoteStream: MediaStream) => {
            setStatus('Подключено');
            setRemoteStreamActive(true);
            if (remoteVideoRef.current) {
              remoteVideoRef.current.srcObject = remoteStream;
            }
          });

          call.on('close', () => {
             setStatus("Звонок завершен");
             setTimeout(onEndCall, 1000);
          });
          
          call.on('error', (err: any) => {
             console.error("Ошибка звонка", err);
             setStatus("Пользователь недоступен");
          });
          
          // Timeout if no answer
          setTimeout(() => {
            if(activeCallRef.current && !activeCallRef.current.open) {
               // optional timeout logic
            }
          }, 30000);
        }

      } catch (err) {
        console.error("Ошибка доступа к медиа:", err);
        setStatus("Доступ к микрофону/камере запрещен");
      }
    };

    start();

    // Timer
    const timer = setInterval(() => {
       if(status === 'Подключено') setDuration(d => d + 1);
    }, 1000);

    return () => {
      clearInterval(timer);
      if (activeCallRef.current) activeCallRef.current.close();
      if (localStreamRef.current) {
        localStreamRef.current.getTracks().forEach(track => track.stop());
      }
    };
  }, []);

  // Toggle Mute/Video logic during call
  const toggleVideo = async () => {
     if (isCameraOn) {
        // Turn off
        const videoTrack = localStreamRef.current?.getVideoTracks()[0];
        if (videoTrack) {
            videoTrack.enabled = false;
            videoTrack.stop(); // Actually stop the light
        }
        setIsCameraOn(false);
     } else {
        // Turn on
        try {
           const newStream = await navigator.mediaDevices.getUserMedia({ video: true, audio: true });
           const newVideoTrack = newStream.getVideoTracks()[0];
           
           if (localStreamRef.current) {
              const oldVideoTrack = localStreamRef.current.getVideoTracks()[0];
              if (oldVideoTrack) localStreamRef.current.removeTrack(oldVideoTrack);
              
              localStreamRef.current.addTrack(newVideoTrack);
              setIsCameraOn(true);
              
              const sender = activeCallRef.current.peerConnection.getSenders().find((s:any) => s.track?.kind === 'video');
              if(sender) {
                 sender.replaceTrack(newVideoTrack);
              }
              
              if (localVideoRef.current) localVideoRef.current.srcObject = localStreamRef.current;
           }
        } catch (e) {
           console.error("Не удалось включить камеру", e);
        }
     }
  };
  
  const toggleMic = () => {
      if (localStreamRef.current) {
         const audioTrack = localStreamRef.current.getAudioTracks()[0];
         if (audioTrack) {
            audioTrack.enabled = !isMicOn;
            setIsMicOn(!isMicOn);
         }
      }
  };

  const formatTime = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins}:${secs.toString().padStart(2, '0')}`;
  };

  return (
    <div className="flex flex-col h-full bg-black relative overflow-hidden z-50">
      {/* Header overlay */}
      <div className="absolute top-0 left-0 right-0 p-4 bg-gradient-to-b from-black/80 to-transparent z-10 flex justify-between items-center">
        <div className="flex items-center space-x-3">
          <div className="bg-discord-dark p-1 rounded-full border border-white/10">
             <img src={partner.avatar} alt={partner.username} className="w-8 h-8 rounded-full" />
          </div>
          <div>
            <div className="text-white font-bold shadow-sm text-lg">{partner.username}</div>
            <div className={`text-xs font-mono flex items-center ${status === 'Подключено' ? 'text-discord-green' : 'text-yellow-500'}`}>
               {status === 'Подключено' && <span className="w-2 h-2 bg-discord-green rounded-full animate-pulse mr-2"></span>}
               {status === 'Подключено' ? formatTime(duration) : status}
            </div>
          </div>
        </div>
        
        <div className="bg-black/40 backdrop-blur-sm px-3 py-1 rounded text-gray-400 text-xs font-mono border border-white/10">
           <Signal size={14} className="inline mr-2"/>
           P2P {isVoiceOnly ? 'Голос' : 'Видео'}
        </div>
      </div>

      {/* Main Grid */}
      <div className="flex-1 grid grid-cols-1 md:grid-cols-2 gap-4 p-4 items-center justify-center bg-[#0f0f0f]">
        
        {/* Remote User */}
        <div className="relative w-full h-full max-h-[600px] bg-discord-light rounded-xl overflow-hidden flex items-center justify-center border border-discord-divider shadow-2xl group">
           {/* Video Element */}
           <video 
              ref={remoteVideoRef} 
              autoPlay 
              playsInline 
              className={`w-full h-full object-cover transition-opacity duration-500 ${remoteStreamActive ? 'opacity-100' : 'opacity-0'}`}
           />
           
           {/* Fallback Avatar (If loading or Voice Only) */}
           <div className="absolute inset-0 flex flex-col items-center justify-center z-0">
               <img 
                 src={partner.avatar} 
                 className={`w-32 h-32 rounded-full border-4 border-discord-blurple mb-4 ${status !== 'Подключено' ? 'animate-pulse' : ''}`} 
                 alt="User"
               />
               {status !== 'Подключено' && <span className="text-gray-400 animate-bounce">Подключение...</span>}
           </div>

           <div className="absolute bottom-4 left-4 bg-black/60 backdrop-blur px-3 py-1 rounded text-white font-medium text-sm z-10">
             {partner.username}
           </div>
        </div>

        {/* Local User */}
        <div className="relative w-full h-full max-h-[600px] bg-discord-light rounded-xl overflow-hidden flex items-center justify-center border border-discord-divider shadow-2xl">
          <video 
            ref={localVideoRef} 
            autoPlay 
            muted 
            playsInline 
            className={`w-full h-full object-cover transform scale-x-[-1] ${!isCameraOn ? 'hidden' : ''}`}
          />
          
          {!isCameraOn && (
            <div className="flex flex-col items-center text-gray-500">
              <div className="w-32 h-32 rounded-full bg-discord-dark flex items-center justify-center mb-4 border-2 border-gray-700">
                 <img src={currentUser.avatar} className="w-full h-full rounded-full opacity-50" />
              </div>
              <span className="mt-2 font-medium flex items-center"><VideoOff size={16} className="mr-2"/> Камера выкл.</span>
            </div>
          )}

          <div className="absolute bottom-4 right-4 bg-black/60 backdrop-blur px-3 py-1 rounded text-white font-medium text-sm">
            Вы
          </div>
        </div>
      </div>

      {/* Control Bar */}
      <div className="bg-discord-dark p-6 flex justify-center items-center space-x-6 pb-8 border-t border-discord-divider">
        <button 
          onClick={toggleVideo}
          className={`p-4 rounded-full transition-all duration-200 ${isCameraOn ? 'bg-discord-light hover:bg-discord-highlight text-white' : 'bg-white text-black'}`}
          title={isCameraOn ? "Выключить камеру" : "Включить камеру"}
        >
          {isCameraOn ? <Video size={24} /> : <VideoOff size={24} />}
        </button>
        
        <button 
          onClick={toggleMic}
          className={`p-4 rounded-full transition-all duration-200 ${isMicOn ? 'bg-discord-light hover:bg-discord-highlight text-white' : 'bg-white text-black'}`}
          title={isMicOn ? "Выключить микрофон" : "Включить микрофон"}
        >
          {isMicOn ? <Mic size={24} /> : <MicOff size={24} />}
        </button>

        <button 
          onClick={onEndCall}
          className="p-4 rounded-full bg-discord-red hover:bg-red-600 text-white transition-all transform hover:scale-110 shadow-lg shadow-red-900/20"
          title="Отключиться"
        >
          <PhoneOff size={24} />
        </button>
      </div>
    </div>
  );
};