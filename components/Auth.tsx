import React, { useState } from 'react';
import { MessageSquare } from 'lucide-react';

interface AuthProps {
  onLogin: (username: string) => void;
}

export const Auth: React.FC<AuthProps> = ({ onLogin }) => {
  const [isLogin, setIsLogin] = useState(true);
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (!username || !password) {
      setError('Пожалуйста, введите имя пользователя и пароль.');
      return;
    }

    const cleanUsername = username.trim();
    // Simple LocalStorage "Database"
    const storedUsersStr = localStorage.getItem('discord_users_db');
    const users = storedUsersStr ? JSON.parse(storedUsersStr) : {};

    if (isLogin) {
      // Login Logic
      if (users[cleanUsername]) {
        if (users[cleanUsername].password === password) {
          onLogin(cleanUsername);
        } else {
          setError('Неверный пароль.');
        }
      } else {
        setError('Пользователь не найден. Пожалуйста, зарегистрируйтесь.');
      }
    } else {
      // Registration Logic
      if (users[cleanUsername]) {
        setError('Имя пользователя уже занято.');
        return;
      }

      // Save new user
      users[cleanUsername] = {
        password: password,
        createdAt: Date.now()
      };
      localStorage.setItem('discord_users_db', JSON.stringify(users));
      
      // Auto login after register
      onLogin(cleanUsername);
    }
  };

  return (
    <div className="w-full h-screen flex items-center justify-center bg-[url('https://cdn.discordapp.com/attachments/883975396833198090/1202956823593484328/discord_background.png')] bg-cover bg-center relative">
      {/* Overlay to darken background */}
      <div className="absolute inset-0 bg-black/40 backdrop-blur-[2px]"></div>
      
      <div className="bg-discord-light p-8 rounded shadow-2xl w-full max-w-sm animate-fade-in relative z-10">
        <div className="text-center mb-8">
          <div className="flex justify-center mb-4">
            <div className="w-12 h-12 bg-discord-blurple rounded-xl flex items-center justify-center">
               <MessageSquare className="text-white w-8 h-8" />
            </div>
          </div>
          <h1 className="text-2xl font-bold text-white">
            {isLogin ? 'С возвращением!' : 'Создать учетную запись'}
          </h1>
          <p className="text-gray-400 mt-2">
            {isLogin ? "Мы так рады видеть вас снова!" : "Начните общаться с друзьями уже сегодня."}
          </p>
        </div>
        
        <form onSubmit={handleSubmit}>
          <div className="mb-4">
            <label className="block text-xs font-bold text-gray-400 uppercase mb-2">
              Имя пользователя <span className="text-red-500">*</span>
            </label>
            <input
              type="text"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              className="w-full bg-discord-dark border-none text-white p-2.5 rounded focus:outline-none focus:ring-2 focus:ring-discord-blurple transition-all"
              required
            />
          </div>

          <div className="mb-6">
            <label className="block text-xs font-bold text-gray-400 uppercase mb-2">
              Пароль <span className="text-red-500">*</span>
            </label>
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full bg-discord-dark border-none text-white p-2.5 rounded focus:outline-none focus:ring-2 focus:ring-discord-blurple transition-all"
              required
            />
          </div>

          {error && (
            <div className="text-white text-xs mb-4 bg-discord-red p-2 rounded font-medium">
              {error}
            </div>
          )}

          <button
            type="submit"
            className="w-full bg-discord-blurple hover:bg-indigo-500 text-white font-bold py-3 rounded transition-colors mb-4"
          >
            {isLogin ? 'Войти' : 'Продолжить'}
          </button>

          <div className="text-sm text-gray-400 mt-2 text-left">
            {isLogin ? (
              <span>
                Нужна учетная запись?{' '}
                <button 
                  type="button"
                  onClick={() => { setIsLogin(false); setError(''); }} 
                  className="text-discord-blurple hover:underline font-medium"
                >
                  Зарегистрироваться
                </button>
              </span>
            ) : (
              <span>
                Уже есть учетная запись?{' '}
                <button 
                  type="button"
                  onClick={() => { setIsLogin(true); setError(''); }} 
                  className="text-discord-blurple hover:underline font-medium"
                >
                  Войти
                </button>
              </span>
            )}
          </div>
        </form>
      </div>
    </div>
  );
};