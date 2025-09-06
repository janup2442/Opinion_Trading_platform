
import { useState, useEffect } from 'react'
import axios from 'axios'
import { useAuth, useSocket } from "../../App"
import BoxContainer from '../../components/box_container';
import { Link, Outlet } from 'react-router';

// API Base URL
const API_BASE_URL = 'http://localhost:5000/api';


function Market(params) {

    const [events, setEvents] = useState([]);

    useEffect(() => {
        fetchEvents();
    }, [])

    const fetchEvents = async () => {
        try {
            const response = await axios.get(`${API_BASE_URL}/events`);
            setEvents(response.data.events || []);
        } catch (error) {
            console.error('Failed to fetch events:', error);
        }
    };
    return (
        <>
            <div className='container'>

                {
                    events?.length > 0 ? events.map((event, index) =>
                    (
                        <BoxContainer>
                            <div className='d-flex align-items-center gap-3' style={{

                                height: '60px',
                            }}>
                                <div className='fw-semibold'>
                                    {index + 1}
                                </div>
                                <div className='fw-semibold bg-dark px-2 py-1 rounded-2'>
                                    <Link to={`/bid/event/${event._id}`} className='nav-link'>{event.title}</Link>
                                </div>
                                <div>
                                    status of event
                                </div>
                            </div>
                        </BoxContainer>
                    )
                    ) : null
                }
            </div>
        </>
    )
}

export default Market