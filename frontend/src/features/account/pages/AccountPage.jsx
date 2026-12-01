// Página de cuenta del usuario (/account): compone perfil + Sobre ti (CV), contraseña, sesiones y reseñas.
import { useAuth } from '../../../context/AuthContext.jsx';
import { ProfileForm } from '../components/ProfileForm.jsx';
import { ChangePasswordForm } from '../components/ChangePasswordForm.jsx';
import { ActiveSessionsCard } from '../components/ActiveSessionsCard.jsx';
import { DeveloperReviewsCard } from '../components/DeveloperReviewsCard.jsx';
import '../account.css';

export default function AccountPage() {
  const { user } = useAuth();

  return (
    <div className="stack">
      <div className="grid grid-2">
        <ProfileForm />
        <ChangePasswordForm />
      </div>
      <ActiveSessionsCard />
      {user.role === 'DEVELOPER' && <DeveloperReviewsCard />}
    </div>
  );
}
