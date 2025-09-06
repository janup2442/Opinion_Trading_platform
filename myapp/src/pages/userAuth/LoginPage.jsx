import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../../App';
import CircularProgress from '@mui/material/CircularProgress';
import BoxContainer from '../../components/box_container';
import Button from '@mui/material/Button';

function LoginPage() {
  const [formData, setFormData] = useState({
    email: '',
    password: ''
  });
  const [message, setMessage] = useState('');
  const [loading, setLoading] = useState(false);
  const { login } = useAuth();
  const navigate = useNavigate();

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    setMessage('');

    const result = await login(formData.email, formData.password);

    if (result.success) {
      navigate('/');
    } else {
      setMessage(result.message);
    }

    setLoading(false);
  };

  const [isHover , setHover] = useState(false);
  const handleCancel = ()=>{
    navigate('/')
  }

  return (
    <div className="text-light min-vh-100 d-flex align-items-center">
      <div className="container">
        <div className="row justify-content-center">
          <div className="col-md-6 col-lg-4">
            <div className="">
              <div className="">
                <BoxContainer customStyle={'p-4 rounded-4'}>
                  <h4 className="mb-4 text-center text-light">Login to your NxtWin Account</h4>

                  {message && (
                    <div className="alert alert-danger" role="alert">
                      {message}
                    </div>
                  )}

                  <form onSubmit={handleSubmit}>
                    <div className="mb-3">
                      <label className="form-label text-light">Email</label>
                      <input
                        type="email"
                        className="form-control bg-dark text-light border-secondary"
                        value={formData.email}
                        onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                        required
                      />
                    </div>

                    <div className="mb-3">
                      <label className="form-label text-light">Password</label>
                      <input
                        type="password"
                        className="form-control bg-dark text-light border-secondary"
                        value={formData.password}
                        onChange={(e) => setFormData({ ...formData, password: e.target.value })}
                        required
                      />
                    </div>

                    <button
                      type="submit"
                      className="btn btn-primary w-100"
                      disabled={loading}
                    >
                      {loading ? (
                        <div className='d-flex gap-2 justify-content-center align-items-center'>
                          <CircularProgress color='inherit' size={'1.5rem'} />
                          <span>Logging In ...</span>
                        </div>
                      ) : 'Login'}
                    </button>
                  </form>
                  <div className='mt-1' onMouseOver={''}>
                      <Button className='w-100' variant={'outlined'} color={'error'} onClick={handleCancel}>Cancel</Button>
                  </div>

                  <div className="text-center mt-3">
                    <Link to="/signup" className="text-decoration-none">
                      Don't have an account? Sign up
                    </Link>
                  </div>
                </BoxContainer>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export default LoginPage;