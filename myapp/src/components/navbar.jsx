
import SearchIcon from '@mui/icons-material/Search';
import { useState } from 'react'
import HomeFilledIcon from '@mui/icons-material/HomeFilled';
import MonetizationOnIcon from '@mui/icons-material/MonetizationOn';
import SignalCellularAltIcon from '@mui/icons-material/SignalCellularAlt';
import LayersIcon from '@mui/icons-material/Layers';
import NotificationsIcon from '@mui/icons-material/Notifications';
import { Link } from 'react-router';
import TocIcon from '@mui/icons-material/Toc';
import { useAuth } from '../App'
import BoxContainer from './box_container';
function Navbar(params) {
    const { user, logout, isAuthenticated } = useAuth();
    return (
        <>
            <div className="py-3 px-3" style={{
                position: 'sticky',
                top: 0,
                zIndex: 1000,
                backgroundColor: '#121212',
                boxShadow: '0 0 40px 10px #121212'
            }}>
                <nav className="row">
                    <div className='col-2'>
                        <div className='d-flex align-items-center'>
                            <IconLink to={"#"} icon={<LayersIcon className='text-success' />} />
                            <span className='ms-2 fw-bold fs-3'>NxtWin</span>
                        </div>
                    </div>

                    <div className="col">
                        <button className="d-md-none btn d-flex bg-dark text-light ms-auto" type="button" data-bs-toggle="collapse" data-bs-target="#collapseExample" aria-expanded="false" aria-controls="collapseExample">
                            <TocIcon />
                        </button>
                        {/* add d-none , to the lower div */}
                        <div className="d-none d-md-block">
                            <div className="row">
                                <div className="col">
                                    <div className='d-flex gap-2'>
                                        <Tabs text={"Home"} icon={<HomeFilledIcon className='mx-2 text-success' />} to={'/'} />
                                        <Tabs text={"Bid"} icon={<MonetizationOnIcon className='mx-2 text-success' />} to={'/bid'} />
                                        <Tabs text={"Simulator"} icon={<SignalCellularAltIcon className='mx-2 text-success' />} to={'/simulator'} />
                                    </div>
                                </div>
                                <div className="col">
                                    <SearchBar />
                                </div>
                                <div className='col'>
                                    <div className='d-flex gap-2'>
                                        <IconLink custom_style={'ms-auto'} icon={<NotificationsIcon className='text-light' />} />
                                        {
                                            isAuthenticated ? (<button className='btn rounded-3 border border-danger text-danger' onClick={logout}>Logout</button>) : (
                                                <BoxContainer customStyle={' rounded-3 border border-success'}>
                                                    <Link className='btn text-success' to={'/login'}>Login</Link>
                                                </BoxContainer>
                                            )
                                        }
                                    </div>
                                </div>
                            </div>
                        </div>
                    </div>

                    <div className="collapse" id="collapseExample">
                        <BoxContainer customStyle={'p-4 rounded-4 mt-4'}>
                            <div className="">
                                <div className="row row-cols-1 gap-2">
                                    <div className="col">
                                        <div className='d-flex flex-column gap-2'>
                                            <Tabs text={"Home"} icon={<HomeFilledIcon className='mx-2 text-success' />} to={'/'} />
                                            <Tabs text={"Bid"} icon={<MonetizationOnIcon className='mx-2 text-success' />} to={'/bid'} />
                                            <Tabs text={"Simulator"} icon={<SignalCellularAltIcon className='mx-2 text-success' />} to={'/simulator'}  customStyle={''}/>
                                        </div>
                                    </div>
                                    <div className="col">
                                        <SearchBar />
                                    </div>
                                    <div className='col'>
                                        <div className='d-flex gap-3'>
                                            {
                                                isAuthenticated ? (<button className='btn rounded-3 border border-danger text-danger' onClick={logout}>Logout</button>) : (
                                                    <BoxContainer customStyle={' rounded-3 border border-success'}>
                                                        <Link className='btn text-success' to={'/login'}>Login</Link>
                                                    </BoxContainer>
                                                )
                                            }
                                        </div>
                                    </div>
                                </div>
                            </div>
                        </BoxContainer>
                    </div>
                </nav>
            </div >
        </>
    )
}

const Tabs = ({ text, icon, to ,customStyle}) => {
    const [isHovered, setHovered] = useState(false);
    return (
        <>
            <div className={`d-flex bg-dark border border-0 rounded-3 ${customStyle}`} style={{
                color: "green"
            }}>
                <Link to={to} replace={true} className='btn fw-thin w-100' style={{
                    color: "rgba(255,255,255,0.7)"
                }
                } >{icon}{text}</Link>
            </div>
        </>
    )
}

const IconLink = ({ to, icon, custom_style }) => {
    return (
        <>
            <div className={`${custom_style} bg-dark border border-0 rounded-3 p-2`}>
                <Link to={to} replace={true}>{icon}</Link>
            </div>
        </>
    )
}

const NotificationIcon = ({ to, icon, custom_style }) => {
    return (
        <>
            <div className={`${custom_style} bg-dark border border-0 rounded-3 p-2`}>
                <Link to={to}>{icon}</Link>
            </div>
        </>
    )
}

const SearchBar = ({
    placeholder = "Search markets, assets, pairs...",
    onSearch,
    className = "",
    style = {},
}) => {
    const [query, setQuery] = useState("");

    const handleChange = (e) => {
        setQuery(e.target.value);
        if (onSearch) {
            onSearch(e.target.value);
        }
    };

    const clearSearch = () => setQuery("");

    return (
        <div
            className={`d-flex align-items-center px-3 py-1 rounded-4 ${className}`}
            style={{
                backgroundColor: "#0f0f0f",
                color: "#fff",
                position: "relative",
                ...style,
                boxShadow: "0 0 15px #084e37ff"
            }}
        >
            <SearchIcon style={{ color: "#00d48f", marginRight: "10px" }} />
            <input
                type="text"
                value={query}
                onChange={handleChange}
                placeholder={placeholder}
                className="form-control bg-transparent border-0 text-light"
                style={{
                    boxShadow: "none",
                }}
            />
            {query && (
                <button
                    onClick={clearSearch}
                    className="btn btn-sm btn-outline-light position-absolute end-0 me-3"
                    style={{
                        background: "none",
                        border: "none",
                        color: "#aaa",
                        fontSize: "18px",
                    }}
                >
                    ×
                </button>
            )}
        </div>
    );
};



export default Navbar