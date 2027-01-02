
import './App.css';
import { Routes, Route} from 'react-router-dom';
import Layout from './components/Layout';
import Userlogin from './auth/Userlogin';
import Registerform from './auth/Registerform';
import ProtectedRouter from './auth/Protect';
import NotFound from './pages/NotFound';
import Statistics from './pages/Statistics';
import Resetpwd from './auth/Resetpwd';
import Resetpwdform from './auth/Resetpwdform';
import UserProfile from './components/Games/Wordle/UserProfile';
import GamleFriends from './pages/GamleFriends';
import PrivateMessages from './pages/PrivateMessages';
import Home from './pages/Home';
import Connectionsgame from './components/Games/Connections/GameLayout';
import Phrazlegame from './components/Games/Phrazle/GameLayout';
import Quordlegame from './components/Games/Quordle/GameLayout';
import Octordlegame from './components/Games/Octordle/GameLayout';
import Spotlegame from './components/Games/Spotle/GameLayout';
import Wordlestats from './components/Games/Wordle/Wordlestats';
import ConnectionStat from './components/Games/Connections/ConnectionStat';
import PhrazleStat from './components/Games/Phrazle/PhrazleStat';
import QuordleStat from './components/Games/Quordle/QuordleStat';
import OctordleStat from './components/Games/Octordle/OctordleStat';
import SpotleStat from './components/Games/Spotle/SpotleStat';
import GamesStat from './components/Games/GamesStat';
import Groups from './pages/Groups';
import Grouppage from './pages/Grouppage';
import GroupInvites from './pages/GroupInvites';
import GroupInfo from './pages/GroupInfo';
import GroupStats from './pages/GroupStats';
import GroupStatsPage from './pages/GroupStatsPage';
import { ToastContainer } from 'react-toastify';
import 'react-toastify/dist/ReactToastify.css';
import AdminText from './pages/AdminText';
import AdminRoute from './auth/AdminRoute';
import UsersList from './pages/UsersList';
import GroupsAdminList from './pages/GroupsAdminList';
import DailyActivity from './pages/DailyActivity';
import AdminGameAnswers from './pages/AdminGameAnswers';
import AdminPushTest from './pages/AdminPushTest';
import GamleIntro from './pages/GamleIntro';
import FAQPage from './pages/FAQPage';
import RulesPage from './pages/RulesPage';
import GameTips from './pages/GameTips';
import GamesPage from './pages/GamesPage';
import { LeaderboardProvider } from "./context/LeaderboardContext";
import { PushSoftAskProvider } from "./context/PushSoftAskContext";
import useScrollRestoration from './hooks/useScrollRestoration';

function App() {
  useScrollRestoration();
  return (
    <PushSoftAskProvider>
    <Layout>
      <LeaderboardProvider>
      <Routes>
        <Route exact path="/" element={<Home/>} />
        <Route exact path="/:group_id" element={<Home/>} />
        <Route exact path="/gamleintro" element={<GamleIntro />} />
        <Route exact path="/gametips" element={<GameTips />} />
        <Route exact path="/faq" element={<FAQPage />} />
        <Route exact path="/rules" element={<RulesPage />} />
        <Route exact path="/login" element={<Userlogin />} />
        <Route exact path="/register" element={<Registerform />} />
        <Route path="/register/:group_id" element={<Registerform />} />
        <Route exact path="*" element={<NotFound/>} />
        <Route exact path='/games' element={<GamesPage/>}/>
        <Route exact path='/wordle' element={<Statistics/>}/>
        <Route exact path= '/connections' element={<Connectionsgame/>}/>
        <Route exact path= '/phrazle' element={<Phrazlegame/>}/>
        <Route exact path='/quordle' element={<Quordlegame/>}/>
        <Route exact path='/octordle' element={<Octordlegame/>}/>
        <Route exact path='/spotle' element={<Spotlegame/>}/>
        <Route exact path="/reset-password" element={<Resetpwd />} />
        <Route exact path="/reset-password/:id/:token" element={<Resetpwdform />} />
        <Route  path='/' element={<ProtectedRouter/>}>
          <Route element={<AdminRoute />}>
            <Route exact path="/admin-text" element={<AdminText />} />
            <Route exact path="/users-list" element={<UsersList />} />
            <Route exact path="/groups-list" element={<GroupsAdminList />} />
            <Route exact path="/daily-activity" element={<DailyActivity />} />
            <Route exact path="/admin-game-answers" element={<AdminGameAnswers />} />
            <Route exact path="/admin-push-test" element={<AdminPushTest />} />
          </Route>
          <Route exact path= '/groups' element={<Groups/>}/>
          <Route exact path = '/group-invites' element = {<GroupInvites/>}/>
          <Route exact path="/group-info/:id" element={<GroupInfo/>} />
          <Route path="/group/:id/stats" element={<GroupStats/>}/>
          <Route path="/group/:id" element={<Grouppage/>}/>
          <Route exact path="/group/:id/stats/:game" element={<GroupStatsPage/>} />
          <Route exact path= '/gamesstat' element={<GamesStat/>}/>
          <Route exact path= '/wordlestats' element={<Wordlestats/>}/>
          <Route exact path= '/connectionstats' element={<ConnectionStat/>}/>
          <Route exact path= '/phrazlestats' element={<PhrazleStat/>}/>
          <Route exact path= '/quordlestats' element={<QuordleStat/>}/>
          <Route exact path= '/octordlestats' element={<OctordleStat/>}/>
          <Route exact path= '/spotlestats' element={<SpotleStat/>}/>
          <Route exact path= '/edit-profile' element={<UserProfile/>}/>
          <Route exact path= '/gamle-friends' element={<GamleFriends/>}/>
          <Route exact path= '/private-messages' element={<PrivateMessages/>}/>
        </Route>
      </Routes>
      </LeaderboardProvider>
    <ToastContainer position="top-right" autoClose={1000}/>
    </Layout>
    </PushSoftAskProvider>

  );
}

export default App;
